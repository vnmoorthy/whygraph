import type {
  Answer,
  AskRequest,
  BenchResult,
  CheckResult,
  Checkpoint,
  CorrectResult,
  ForgetResult,
  Graph,
  Health,
  IngestResult,
  MemoryEvent,
  MemorySources,
  QuarantineItem,
  RepoFile,
  RepoId,
  RepoTree,
  WhyRequest,
} from './types';

const BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api';

/**
 * Dev-only fixture mode (`?demo=1`), for screenshots while the backend is down.
 * It is compiled out of production builds and the UI labels it "FIXTURE" in the top bar.
 */
export const FIXTURE_MODE: boolean =
  import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo');

export class ApiError extends Error {
  status: number;
  detail: string;
  offline: boolean;
  constructor(status: number, detail: string, offline = false) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.offline = offline;
  }
}

export function isAbort(e: unknown): boolean {
  return e instanceof DOMException ? e.name === 'AbortError' : (e as { name?: string } | null)?.name === 'AbortError';
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.detail;
  if (e instanceof Error) return e.message;
  return String(e);
}

const OFFLINE_MSG = 'Can’t reach the WhyGraph API on 127.0.0.1:8787. Start the backend, then retry.';

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  if (FIXTURE_MODE) {
    const { fixture } = await import('./fixtures');
    return fixture<T>(method, path, body, signal);
  }
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new ApiError(0, OFFLINE_MSG, true);
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  if (!res.ok) {
    // The Vite proxy answers 500/502/504 with a non-JSON body when nothing listens on :8787.
    if (!isJson && res.status >= 500) throw new ApiError(res.status, OFFLINE_MSG, true);
    let detail = `${res.status} ${res.statusText}`.trim();
    if (isJson) {
      try {
        const j = (await res.json()) as { detail?: unknown };
        if (typeof j.detail === 'string') detail = j.detail;
        else if (Array.isArray(j.detail)) {
          detail = j.detail
            .map((d: { msg?: string; loc?: unknown[] }) => `${d.msg ?? 'invalid'}${d.loc ? ` (${d.loc.join('.')})` : ''}`)
            .join('; ');
        } else if (j.detail !== undefined) detail = JSON.stringify(j.detail);
      } catch {
        /* keep status text */
      }
    }
    throw new ApiError(res.status, detail);
  }
  if (!isJson) {
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ApiError(res.status, 'The API returned a non-JSON response.');
    }
  }
  return (await res.json()) as T;
}

const q = (params: Record<string, string | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v as string)}`)
    .join('&');

export const api = {
  health: (signal?: AbortSignal) => request<Health>('GET', '/health', undefined, signal),
  newSession: () => request<{ session_id: string }>('POST', '/session/new', {}),
  tree: (repo: RepoId, signal?: AbortSignal) => request<RepoTree>('GET', `/repo/tree?${q({ repo })}`, undefined, signal),
  file: (repo: RepoId, path: string, signal?: AbortSignal) =>
    request<RepoFile>('GET', `/repo/file?${q({ repo, path })}`, undefined, signal),
  why: (body: WhyRequest, signal?: AbortSignal) => request<Answer>('POST', '/why', body, signal),
  ask: (body: AskRequest, signal?: AbortSignal) => request<Answer>('POST', '/ask', body, signal),
  check: (body: { input: string; kind: 'plan' | 'diff'; session_id: string }, signal?: AbortSignal) =>
    request<CheckResult>('POST', '/check', body, signal),
  feedback: (body: { session_id: string; question: string; answer: string; rating: 'up' | 'down' }) =>
    request<{ ok: boolean; event?: MemoryEvent }>('POST', '/feedback', body),
  correct: (body: { session_id: string; question: string; answer: string; correction: string }) =>
    request<CorrectResult>('POST', '/correct', body),
  forget: (ref: string) => request<ForgetResult>('POST', '/forget', { ref }),
  graph: (signal?: AbortSignal) => request<Graph>('GET', '/memory/graph', undefined, signal),
  sources: (signal?: AbortSignal) => request<MemorySources>('GET', '/memory/sources', undefined, signal),
  events: (signal?: AbortSignal) => request<MemoryEvent[]>('GET', '/memory/events', undefined, signal),
  checkpoints: (signal?: AbortSignal) =>
    request<{ checkpoints: Checkpoint[] }>('GET', '/checkpoints', undefined, signal),
  benchRun: (signal?: AbortSignal) => request<BenchResult>('POST', '/bench/run', {}, signal),
  benchLast: (signal?: AbortSignal) => request<BenchResult>('GET', '/bench/last', undefined, signal),
  quarantine: (signal?: AbortSignal) => request<{ items: QuarantineItem[] }>('GET', '/quarantine', undefined, signal),
  quarantineAction: (id: string, action: 'promote' | 'reject') =>
    request<{ ok: boolean }>('POST', `/quarantine/${encodeURIComponent(id)}/${action}`, {}),
  ingest: (body: { title: string; text: string; source: string }) => request<IngestResult>('POST', '/ingest', body),
};
