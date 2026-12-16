import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, errorMessage, isAbort } from './api';
import type { Answer, Health, RecallMode, RepoId, TraceStep } from './types';
import { setColorTheme, type Theme } from './lib/colors';

export type TabId = 'why' | 'check' | 'memory' | 'bench' | 'build';

export const DEFAULT_REPO: RepoId = 'acme-pay';
export const DEFAULT_FILE = 'payments/retry.ts';
export const DEMO_LINE = 42;

export type Query =
  | { kind: 'why'; repo: RepoId; file: string; line: number; line_end?: number; codeText?: string; question?: string }
  | { kind: 'ask'; question: string; scope: 'repo' | 'build'; repo?: RepoId };

export interface RunState {
  query: Query | null;
  status: 'idle' | 'loading' | 'done' | 'error';
  answer?: Answer;
  error?: string;
  startedAt?: number;
  mode: RecallMode;
}

export type ToastTone = 'success' | 'info' | 'error' | 'memory';
export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: ToastTone;
}

export function questionText(q: Query | null): string {
  if (!q) return '';
  if (q.kind === 'ask') return q.question;
  if (q.question) return q.question;
  const range = q.line_end && q.line_end !== q.line ? `${q.line}-${q.line_end}` : `${q.line}`;
  return `Why is ${q.file}:${range} written this way?`;
}

/** Runs /why and /ask with cancel support. Each caller (Why tab, Build tab) owns one. */
export function useAnswerRunner(ensureSession: () => Promise<string>, mode: RecallMode, onLatency?: (ms: number) => void) {
  const [state, setState] = useState<RunState>({ query: null, status: 'idle', mode });
  const ctrl = useRef<AbortController | null>(null);
  const latest = useRef(state);
  latest.current = state;

  const run = useCallback(
    async (query: Query, runMode: RecallMode = mode) => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      setState({ query, status: 'loading', startedAt: performance.now(), mode: runMode });
      try {
        const session_id = await ensureSession();
        const answer =
          query.kind === 'why'
            ? await api.why(
                {
                  file: query.file,
                  line: query.line,
                  line_end: query.line_end,
                  question: query.question,
                  session_id,
                  mode: runMode,
                  repo: query.repo,
                },
                c.signal,
              )
            : await api.ask({ question: query.question, session_id, mode: runMode, scope: query.scope, repo: query.repo }, c.signal);
        if (c.signal.aborted) return;
        setState({ query, status: 'done', answer: normalizeAnswer(answer), mode: runMode });
        onLatency?.(answer.latency_ms);
      } catch (e) {
        if (isAbort(e)) return;
        setState({ query, status: 'error', error: errorMessage(e), mode: runMode });
      }
    },
    [ensureSession, mode, onLatency],
  );

  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setState((s) => (s.status === 'loading' ? { ...s, status: s.answer ? 'done' : 'idle' } : s));
  }, []);

  const rerun = useCallback(
    (m: RecallMode) => {
      const q = latest.current.query;
      if (q) void run(q, m);
    },
    [run],
  );

  useEffect(() => () => ctrl.current?.abort(), []);
  return { state, run, cancel, rerun };
}

/** Defensive defaults so a partially implemented backend never crashes the UI. */
export function normalizeAnswer(a: Answer): Answer {
  return {
    ...a,
    answer: a.answer ?? '',
    citations: Array.isArray(a.citations) ? a.citations : [],
    trace: Array.isArray(a.trace) ? (a.trace as TraceStep[]) : [],
    graph: a.graph && Array.isArray(a.graph.nodes) ? { ...a.graph, edges: Array.isArray(a.graph.edges) ? a.graph.edges : [] } : { nodes: [], edges: [] },
    superseded: Array.isArray(a.superseded) ? a.superseded : [],
  };
}

interface AppCtx {
  theme: Theme;
  toggleTheme: () => void;
  mode: RecallMode;
  setMode: (m: RecallMode) => void;
  sessionId: string | null;
  newSession: () => Promise<void>;
  ensureSession: () => Promise<string>;
  repo: RepoId;
  setRepo: (r: RepoId) => void;
  file: string;
  setFile: (f: string) => void;
  tab: TabId;
  setTab: (t: TabId) => void;
  health: Health | null;
  healthError: string | null;
  healthLoading: boolean;
  refreshHealth: () => void;
  why: ReturnType<typeof useAnswerRunner>;
  askWhy: (q: Omit<Extract<Query, { kind: 'why' }>, 'kind'>) => void;
  askRepo: (question: string) => void;
  lastLatency: number | null;
  setLastLatency: (ms: number) => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  memoryVersion: number;
  bumpMemory: () => void;
  forgetTarget: { open: boolean; ref?: string };
  openForget: (ref?: string) => void;
  closeForget: () => void;
  traceDrawer: { open: boolean; steps: TraceStep[]; title: string; raw?: unknown };
  openTrace: (steps: TraceStep[], title: string, raw?: unknown) => void;
  closeTrace: () => void;
  paletteOpen: boolean;
  setPaletteOpen: (b: boolean) => void;
  panelWide: boolean;
  setPanelWide: (b: boolean) => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

const MODE_KEY = 'whygraph.mode';
const THEME_KEY = 'whygraph.theme';

function initialTheme(): Theme {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(THEME_KEY) : null;
  if (saved === 'light' || saved === 'dark') return saved;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const t = initialTheme();
    setColorTheme(t);
    document.documentElement.dataset.theme = t;
    return t;
  });
  const toggleTheme = useCallback(() => {
    setTheme((cur) => {
      const next: Theme = cur === 'dark' ? 'light' : 'dark';
      setColorTheme(next);
      document.documentElement.dataset.theme = next;
      localStorage.setItem(THEME_KEY, next);
      return next;
    });
  }, []);
  const [mode, setModeState] = useState<RecallMode>(() => {
    const m = (typeof localStorage !== 'undefined' && localStorage.getItem(MODE_KEY)) as RecallMode | null;
    return m === 'off' || m === 'vector' || m === 'graph' ? m : 'graph';
  });
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [repo, setRepoState] = useState<RepoId>(DEFAULT_REPO);
  const [file, setFile] = useState<string>(DEFAULT_FILE);
  const [tab, setTab] = useState<TabId>('why');
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [lastLatency, setLastLatencyState] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [memoryVersion, setMemoryVersion] = useState(0);
  const [forgetTarget, setForgetTarget] = useState<{ open: boolean; ref?: string }>({ open: false });
  const [traceDrawer, setTraceDrawer] = useState<{ open: boolean; steps: TraceStep[]; title: string; raw?: unknown }>({
    open: false,
    steps: [],
    title: '',
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [panelWide, setPanelWide] = useState(false);

  const sessionPromise = useRef<Promise<string> | null>(null);
  const sessionRef = useRef<string | null>(null);
  sessionRef.current = sessionId;

  useEffect(() => {
    document.documentElement.dataset.mode = mode;
    localStorage.setItem(MODE_KEY, mode);
  }, [mode]);

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.tone === 'error' ? 7000 : 4800);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);

  const createSession = useCallback(async (): Promise<string> => {
    const r = await api.newSession();
    setSessionId(r.session_id);
    sessionRef.current = r.session_id;
    return r.session_id;
  }, []);

  const ensureSession = useCallback(async (): Promise<string> => {
    if (sessionRef.current) return sessionRef.current;
    if (!sessionPromise.current) {
      sessionPromise.current = createSession().finally(() => {
        sessionPromise.current = null;
      });
    }
    return sessionPromise.current;
  }, [createSession]);

  const newSession = useCallback(async () => {
    try {
      await createSession();
      toast({ tone: 'success', title: 'Fresh session', body: 'Short-term context cleared. Long-term memory persists.' });
    } catch (e) {
      toast({ tone: 'error', title: 'Could not start a session', body: errorMessage(e) });
    }
  }, [createSession, toast]);

  const refreshHealth = useCallback(() => {
    const c = new AbortController();
    api
      .health(c.signal)
      .then((h) => {
        setHealth(h);
        setHealthError(null);
        if (!sessionRef.current) void ensureSession().catch(() => undefined);
      })
      .catch((e) => {
        if (isAbort(e)) return;
        setHealthError(errorMessage(e));
      })
      .finally(() => setHealthLoading(false));
  }, [ensureSession]);

  useEffect(() => {
    refreshHealth();
    const t = window.setInterval(refreshHealth, 8000);
    return () => window.clearInterval(t);
  }, [refreshHealth]);

  const setLastLatency = useCallback((ms: number) => setLastLatencyState(ms), []);
  const why = useAnswerRunner(ensureSession, mode, setLastLatency);

  const modeRef = useRef(mode);
  const setMode = useCallback(
    (m: RecallMode) => {
      if (modeRef.current === m) return;
      modeRef.current = m;
      setModeState(m);
      // Re-ask the current question in the new mode so Off / Vector / Graph can be compared live.
      if (why.state.query && why.state.status !== 'idle') why.rerun(m);
    },
    [why],
  );

  const setRepo = useCallback((r: RepoId) => {
    setRepoState(r);
    setFile(r === DEFAULT_REPO ? DEFAULT_FILE : '');
  }, []);

  const askWhy = useCallback(
    (q: Omit<Extract<Query, { kind: 'why' }>, 'kind'>) => {
      setTab('why');
      void why.run({ kind: 'why', ...q });
    },
    [why],
  );
  const askRepo = useCallback(
    (question: string) => {
      setTab('why');
      void why.run({ kind: 'ask', question, scope: 'repo', repo });
    },
    [why, repo],
  );

  const bumpMemory = useCallback(() => setMemoryVersion((v) => v + 1), []);
  const openForget = useCallback((ref?: string) => setForgetTarget({ open: true, ref }), []);
  const closeForget = useCallback(() => setForgetTarget((f) => ({ ...f, open: false })), []);
  const openTrace = useCallback(
    (steps: TraceStep[], title: string, raw?: unknown) => setTraceDrawer({ open: true, steps, title, raw }),
    [],
  );
  const closeTrace = useCallback(() => setTraceDrawer((t) => ({ ...t, open: false })), []);

  const value = useMemo<AppCtx>(
    () => ({
      theme,
      toggleTheme,
      mode,
      setMode,
      sessionId,
      newSession,
      ensureSession,
      repo,
      setRepo,
      file,
      setFile,
      tab,
      setTab,
      health,
      healthError,
      healthLoading,
      refreshHealth,
      why,
      askWhy,
      askRepo,
      lastLatency,
      setLastLatency,
      toasts,
      toast,
      dismissToast,
      memoryVersion,
      bumpMemory,
      forgetTarget,
      openForget,
      closeForget,
      traceDrawer,
      openTrace,
      closeTrace,
      paletteOpen,
      setPaletteOpen,
      panelWide,
      setPanelWide,
    }),
    [
      theme,
      toggleTheme,
      mode,
      setMode,
      sessionId,
      newSession,
      ensureSession,
      repo,
      setRepo,
      file,
      tab,
      health,
      healthError,
      healthLoading,
      refreshHealth,
      why,
      askWhy,
      askRepo,
      lastLatency,
      setLastLatency,
      toasts,
      toast,
      dismissToast,
      memoryVersion,
      bumpMemory,
      forgetTarget,
      openForget,
      closeForget,
      traceDrawer,
      openTrace,
      closeTrace,
      paletteOpen,
      panelWide,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
