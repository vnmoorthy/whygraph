import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Highlight, type PrismTheme } from 'prism-react-renderer';
import { AnimatePresence, motion } from 'motion/react';
import { FileCode2, MousePointerClick, Sparkles } from 'lucide-react';
import { api, errorMessage, isAbort } from '../api';
import { kindColor, kindLabel, withAlpha } from '../lib/colors';
import { DEFAULT_FILE, DEFAULT_REPO, DEMO_LINE, useApp } from '../state';
import type { Annotation, RepoFile } from '../types';
import { EmptyState, ErrorState, Kbd, Spinner, cx } from './ui';

const lightCode: PrismTheme = {
  plain: { color: '#1e293b', backgroundColor: 'transparent' },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: '#94a3b8', fontStyle: 'italic' } },
    { types: ['punctuation'], style: { color: '#64748b' } },
    { types: ['keyword', 'module', 'control-flow'], style: { color: '#7c3aed' } },
    { types: ['string', 'char', 'attr-value', 'template-string', 'inserted'], style: { color: '#047857' } },
    { types: ['number', 'boolean', 'constant'], style: { color: '#b45309' } },
    { types: ['function', 'method'], style: { color: '#0e7490' } },
    { types: ['class-name', 'builtin', 'maybe-class-name', 'type'], style: { color: '#be185d' } },
    { types: ['operator'], style: { color: '#475569' } },
    { types: ['property', 'parameter', 'attr-name'], style: { color: '#1e293b' } },
    { types: ['regex', 'deleted'], style: { color: '#be123c' } },
    { types: ['tag'], style: { color: '#0369a1' } },
  ],
};

const darkCode: PrismTheme = {
  plain: { color: '#d4d4d8', backgroundColor: 'transparent' },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: '#5d5d6e', fontStyle: 'italic' } },
    { types: ['punctuation'], style: { color: '#8a8a9a' } },
    { types: ['keyword', 'module', 'control-flow'], style: { color: '#c4b5fd' } },
    { types: ['string', 'char', 'attr-value', 'template-string', 'inserted'], style: { color: '#86efac' } },
    { types: ['number', 'boolean', 'constant'], style: { color: '#fcd34d' } },
    { types: ['function', 'method'], style: { color: '#67e8f9' } },
    { types: ['class-name', 'builtin', 'maybe-class-name', 'type'], style: { color: '#f9a8d4' } },
    { types: ['operator'], style: { color: '#a1a1aa' } },
    { types: ['property', 'parameter', 'attr-name'], style: { color: '#e4e4e7' } },
    { types: ['regex', 'deleted'], style: { color: '#fda4af' } },
    { types: ['tag'], style: { color: '#7dd3fc' } },
  ],
};

function prismLang(lang: string | undefined, path: string): string {
  const l = (lang ?? '').toLowerCase();
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  const k = l || ext;
  if (['ts', 'typescript', 'tsx'].includes(k)) return 'tsx';
  if (['js', 'javascript', 'jsx', 'mjs'].includes(k)) return 'jsx';
  if (['py', 'python'].includes(k)) return 'python';
  if (['md', 'markdown'].includes(k)) return 'markdown';
  if (['yml', 'yaml'].includes(k)) return 'yaml';
  if (k === 'json') return 'json';
  if (['go', 'rust', 'cpp', 'swift', 'kotlin', 'graphql'].includes(k)) return k;
  return 'tsx';
}

export default function CodeViewer() {
  const { repo, file, askWhy, why, toast, theme: appTheme } = useApp();
  const [data, setData] = useState<RepoFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);
  const [hoverDot, setHoverDot] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!file) {
      setData(null);
      setError(null);
      return;
    }
    const c = new AbortController();
    setLoading(true);
    setError(null);
    setSel(null);
    api
      .file(repo, file, c.signal)
      .then((d) => {
        setData({ ...d, annotations: Array.isArray(d.annotations) ? d.annotations : [] });
      })
      .catch((e) => {
        if (!isAbort(e)) setError(errorMessage(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [repo, file, reload]);

  const lines = useMemo(() => (data?.content ?? '').replace(/\n$/, '').split('\n'), [data]);
  const annByLine = useMemo(() => {
    const m = new Map<number, Annotation[]>();
    for (const a of data?.annotations ?? []) m.set(a.line, [...(m.get(a.line) ?? []), a]);
    return m;
  }, [data]);

  const isDemoFile = repo === DEFAULT_REPO && file === DEFAULT_FILE;

  // Bring the demo line into view on first load so the stage path is one click.
  useEffect(() => {
    if (!data || !scroller.current) return;
    const target = isDemoFile ? DEMO_LINE : (data.annotations[0]?.line ?? 0);
    if (!target || target < 12) return;
    const el = scroller.current.querySelector<HTMLElement>(`[data-line="${target}"]`);
    if (el) scroller.current.scrollTo({ top: Math.max(0, el.offsetTop - scroller.current.clientHeight * 0.38), behavior: 'smooth' });
  }, [data, isDemoFile]);

  const lo = sel ? Math.min(sel.a, sel.b) : 0;
  const hi = sel ? Math.max(sel.a, sel.b) : 0;

  const ask = useCallback(() => {
    if (!sel || !data) return;
    askWhy({
      repo,
      file: data.path || file,
      line: lo,
      line_end: hi !== lo ? hi : undefined,
      codeText: lines.slice(lo - 1, hi).join('\n'),
    });
  }, [sel, data, askWhy, repo, file, lo, hi, lines]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.key === 'w' || e.key === 'W' || e.key === 'Enter') && sel) {
        e.preventDefault();
        ask();
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && sel) {
        e.preventDefault();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        const n = Math.min(lines.length, Math.max(1, (e.shiftKey ? sel.b : hi) + d));
        setSel(e.shiftKey ? { a: sel.a, b: n } : { a: n, b: n });
        scroller.current?.querySelector(`[data-line="${n}"]`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Escape' && sel) {
        setSel(null);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [sel, ask, lines.length, hi]);

  const onLineClick = (n: number, shift: boolean) => {
    if (shift && sel) setSel({ a: sel.a, b: n });
    else if (sel && lo === n && hi === n) setSel(null);
    else setSel({ a: n, b: n });
  };

  const asked = why.state.query?.kind === 'why' && why.state.query.file === (data?.path || file) && why.state.query.repo === repo ? why.state.query : null;
  const askedLo = asked?.line ?? 0;
  const askedHi = asked ? (asked.line_end ?? asked.line) : 0;
  const asking = why.state.status === 'loading' && !!asked;

  const parts = (data?.path || file).split('/');
  const fname = parts.pop();

  return (
    <section className="glass relative flex h-full min-h-0 flex-col overflow-hidden rounded-2xl" aria-label="Code viewer">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-white/[0.06] px-4">
        <FileCode2 size={14} className="text-cyan-300/80" />
        <div className="min-w-0 truncate font-mono text-[12.5px]">
          <span className="text-zinc-500">{parts.length ? parts.join('/') + '/' : ''}</span>
          <span className="text-zinc-100">{fname || 'no file'}</span>
        </div>
        {data && (
          <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-px font-mono text-[10px] uppercase text-zinc-400">
            {data.language || prismLang(undefined, data.path)}
          </span>
        )}
        {data && data.annotations.length > 0 && (
          <span className="rounded border border-violet-300/20 bg-violet-400/10 px-1.5 py-px font-mono text-[10px] text-violet-200">
            {data.annotations.length} memories
          </span>
        )}
        {loading && <Spinner size={12} className="ml-1" />}
        <div className="ml-auto hidden items-center gap-1.5 text-[11px] text-zinc-500 xl:flex">
          <MousePointerClick size={12} /> click a line <span className="text-zinc-700">·</span> <Kbd>⇧</Kbd> range <span className="text-zinc-700">·</span>
          <Kbd>W</Kbd> ask why
        </div>
      </header>

      <div ref={scroller} className="scroll-thin relative min-h-0 flex-1 overflow-auto py-2">
        {error && (
          <div className="p-4">
            <ErrorState message={error} onRetry={() => setReload((r) => r + 1)} />
          </div>
        )}
        {!error && !file && (
          <EmptyState icon={<FileCode2 size={20} />} title="Pick a file" body="Choose a file from the tree on the left, then click any line to ask why it exists." />
        )}
        {!error && loading && !data && (
          <div className="space-y-2.5 px-6 py-3">
            {Array.from({ length: 22 }).map((_, i) => (
              <div key={i} className="skeleton h-3" style={{ width: `${20 + ((i * 37) % 60)}%`, marginLeft: `${(i % 4) * 16}px` }} />
            ))}
          </div>
        )}
        {!error && data && (
          <Highlight code={lines.join('\n')} language={prismLang(data.language, data.path)} theme={appTheme === 'light' ? lightCode : darkCode}>
            {({ tokens, getLineProps, getTokenProps }) => (
              <div className="min-w-full w-max pb-24 font-mono text-[12.5px] leading-[22px]">
                {tokens.map((line, i) => {
                  const n = i + 1;
                  const anns = annByLine.get(n);
                  const color = anns ? kindColor(anns[0].kind) : null;
                  const selected = !!sel && n >= lo && n <= hi;
                  const isAsked = !!asked && n >= askedLo && n <= askedHi;
                  const hint = isDemoFile && n === DEMO_LINE && !sel && !asked;
                  const lineProps = getLineProps({ line });
                  return (
                    <div
                      key={i}
                      data-line={n}
                      onClick={(e) => onLineClick(n, e.shiftKey)}
                      className={cx('code-line relative flex cursor-pointer', hint && 'hint-pulse')}
                      style={{
                        background: selected
                          ? 'color-mix(in oklab, var(--accent) 16%, transparent)'
                          : isAsked
                            ? 'color-mix(in oklab, var(--accent) 8%, transparent)'
                            : color
                              ? withAlpha(color, 0.055)
                              : undefined,
                        boxShadow: selected ? 'inset 2px 0 0 var(--accent)' : isAsked ? 'inset 2px 0 0 color-mix(in oklab, var(--accent) 55%, transparent)' : undefined,
                      }}
                    >
                      <div className="sticky left-0 z-10 flex w-[68px] shrink-0 items-center justify-end gap-2 bg-[var(--gutter)] pr-3 backdrop-blur-sm select-none">
                        {anns ? (
                          <span
                            className="relative flex h-4 w-4 items-center justify-center"
                            onMouseEnter={() => setHoverDot(n)}
                            onMouseLeave={() => setHoverDot((h) => (h === n ? null : h))}
                          >
                            <span className="gutter-dot h-[7px] w-[7px] rounded-full" style={{ background: color!, color: color! }} />
                            {anns.length > 1 && <span className="absolute -right-1 -top-1 font-mono text-[8px] text-zinc-400">{anns.length}</span>}
                          </span>
                        ) : (
                          <span className="w-4" />
                        )}
                        <span className={cx('w-7 text-right text-[11.5px] tabular', selected ? 'text-zinc-100' : anns ? 'text-zinc-400' : 'text-zinc-600')}>
                          {n}
                        </span>
                      </div>
                      <div className={cx(lineProps.className, 'whitespace-pre pl-3 pr-6')} style={lineProps.style}>
                        {line.map((token, key) => (
                          <span key={key} {...getTokenProps({ token })} />
                        ))}
                        {line.length === 1 && line[0].empty ? ' ' : null}
                        {selected && n === hi && (
                          <motion.button
                            initial={{ opacity: 0, x: -4, scale: 0.95 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              ask();
                            }}
                            className="ml-4 inline-flex h-[20px] -translate-y-px items-center gap-1 rounded-md bg-[linear-gradient(135deg,var(--accent),var(--accent-2))] px-2 align-middle font-sans text-[11.5px] font-semibold text-[#fff] shadow-[0_6px_20px_-6px_var(--accent)] hover:brightness-110"
                          >
                            Why? <Sparkles size={11} />
                          </motion.button>
                        )}
                        {isAsked && asking && n === askedHi && (
                          <span className="ml-3 inline-flex items-center gap-1 align-middle font-sans text-[11px] text-zinc-400">
                            <Spinner size={10} /> recalling…
                          </span>
                        )}
                        {hint && (
                          <span className="ml-4 align-middle font-sans text-[11px] text-violet-300/70">← click this line, then press W</span>
                        )}
                      </div>
                      <AnimatePresence>
                        {hoverDot === n && anns && (
                          <motion.div
                            initial={{ opacity: 0, y: -2 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="glass-strong absolute left-[60px] top-[24px] z-30 w-[300px] rounded-xl p-2.5 font-sans"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Memory on line {n}</div>
                            {anns.map((a, j) => (
                              <div key={j} className="flex items-start gap-2 py-1">
                                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: kindColor(a.kind) }} />
                                <div className="min-w-0">
                                  <div className="text-[12px] leading-snug text-zinc-200">{a.label}</div>
                                  <div className="font-mono text-[10.5px]" style={{ color: kindColor(a.kind) }}>
                                    {kindLabel(a.kind)} · {a.ref}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </Highlight>
        )}
      </div>
      {sel && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2">
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-strong pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-1.5 text-[12px] text-zinc-300"
          >
            <span className="font-mono text-zinc-100">
              {fname}:{lo}
              {hi !== lo ? `-${hi}` : ''}
            </span>
            <span className="text-zinc-600">·</span>
            <button
              onClick={() => {
                if (!sel) return;
                ask();
                if (!data) toast({ tone: 'error', title: 'File not loaded' });
              }}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:brightness-125"
            >
              Ask why <Kbd>W</Kbd>
            </button>
          </motion.div>
        </div>
      )}
    </section>
  );
}
