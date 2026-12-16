import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Eraser, Info, ListTree, Network, Search, ShieldCheck, Sparkles, X, XCircle } from 'lucide-react';
import { api, errorMessage } from '../api';
import { kindFromRef, withAlpha } from '../lib/colors';
import { SponsorTag, isImpactStep, stepColor, stepIcon, stepSponsor } from './AnswerView';
import { fmtMs } from '../lib/format';
import { useApp } from '../state';
import type { ForgetResult, SourceDoc } from '../types';
import { Button, ErrorState, RefChip, Spinner, cx } from './ui';

function useEsc(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[72px_1fr] gap-2 py-1">
      <div className="font-mono text-[10.5px] uppercase tracking-wider text-zinc-600">{k}</div>
      <div className="min-w-0 text-[12px] text-zinc-300">{children}</div>
    </div>
  );
}

export function TraceDrawer() {
  const { traceDrawer, closeTrace } = useApp();
  const [raw, setRaw] = useState(false);
  useEsc(traceDrawer.open, closeTrace);
  const total = traceDrawer.steps.reduce((a, s) => a + (s.ms || 0), 0);
  return (
    <AnimatePresence>
      {traceDrawer.open && (
        <>
          <motion.div
            key="scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeTrace}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
          />
          <motion.aside
            key="drawer"
            role="dialog"
            aria-label="Memory Trace"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 40 }}
            className="glass-strong fixed inset-y-0 right-0 z-50 flex w-[min(580px,100vw)] flex-col rounded-l-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)]/15 text-[var(--accent)]">
                <ListTree size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold tracking-tight text-zinc-100">Memory Trace</div>
                <div className="truncate text-[12px] text-zinc-500">{traceDrawer.title}</div>
              </div>
              <span className="font-mono text-[12px] text-zinc-400 tabular">{fmtMs(total)}</span>
              <button aria-label="Close trace" onClick={closeTrace} className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-100">
                <X size={16} />
              </button>
            </div>
            <div className="scroll-thin flex-1 space-y-2.5 overflow-y-auto p-4">
              {traceDrawer.steps.length === 0 && <div className="p-6 text-center text-[12.5px] text-zinc-500">This answer carried no trace steps.</div>}
              {traceDrawer.steps.map((s, i) => {
                const c = stepColor(s);
                const Icon = stepIcon(s);
                const sponsor = stepSponsor(s);
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="relative rounded-xl border border-white/[0.07] bg-black/30 p-3 pl-4"
                  >
                    <span className="absolute inset-y-3 left-0 w-[2px] rounded-full" style={{ background: c }} />
                    <div className="mb-1 flex items-center gap-2">
                      <span className="font-mono text-[10.5px] text-zinc-600">#{i + 1}</span>
                      <Icon size={13} style={{ color: c }} />
                      <span
                        className="rounded px-1.5 py-px font-mono text-[10.5px] font-semibold uppercase"
                        style={{ color: c, background: withAlpha(c, 0.12) }}
                      >
                        {isImpactStep(s) ? 'impact' : s.op}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-zinc-200">{s.label}</span>
                      {sponsor && <SponsorTag name={sponsor} />}
                      <span className="font-mono text-[11px] text-zinc-400 tabular">{fmtMs(s.ms)}</span>
                    </div>
                    {s.detail && <KV k="detail">{s.detail}</KV>}
                    {s.dataset && (
                      <KV k="dataset">
                        <span className="font-mono">{s.dataset}</span>
                      </KV>
                    )}
                    {s.query && (
                      <KV k="query">
                        <span className="whitespace-pre-wrap break-words font-mono text-[11.5px] text-cyan-200/90">{s.query}</span>
                      </KV>
                    )}
                    {s.nodes && s.nodes.length > 0 && (
                      <KV k={`nodes ${s.nodes.length}`}>
                        <div className="flex flex-wrap gap-1">
                          {s.nodes.slice(0, 40).map((n) => (
                            <RefChip key={n} refId={n} kind={kindFromRef(n)} size="xs" />
                          ))}
                        </div>
                      </KV>
                    )}
                    {s.writes && s.writes.length > 0 && (
                      <KV k="writes">
                        <div className="flex flex-wrap gap-1">
                          {s.writes.map((n) => (
                            <RefChip key={n} refId={n} kind="correction" size="xs" />
                          ))}
                        </div>
                      </KV>
                    )}
                    {s.model && (
                      <KV k="model">
                        <span className="font-mono">{s.model}</span>
                      </KV>
                    )}
                  </motion.div>
                );
              })}
              {traceDrawer.raw !== undefined && (
                <div className="pt-1">
                  <button onClick={() => setRaw((r) => !r)} className="text-[12px] font-medium text-zinc-400 hover:text-zinc-100">
                    {raw ? '▾' : '▸'} Raw recall payload (JSON)
                  </button>
                  {raw && (
                    <pre className="scroll-thin mt-2 max-h-[420px] overflow-auto rounded-xl border border-white/[0.07] bg-black/50 p-3 font-mono text-[11px] leading-relaxed text-zinc-400">
                      {JSON.stringify(traceDrawer.raw, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

const PROBE_ICON: Record<string, typeof Search> = { graph: Network, vector: Search, ask: Sparkles };

export function ForgetDialog() {
  const { forgetTarget, closeForget, why, bumpMemory, toast } = useApp();
  const [ref, setRef] = useState('');
  const [sources, setSources] = useState<{ name: string; docs: SourceDoc[] }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ForgetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEsc(forgetTarget.open, closeForget);

  useEffect(() => {
    if (!forgetTarget.open) return;
    setRef(forgetTarget.ref ?? '');
    setResult(null);
    setError(null);
    api
      .sources()
      .then((s) => setSources(s.datasets ?? []))
      .catch(() => setSources([]));
  }, [forgetTarget.open, forgetTarget.ref]);

  const cited = useMemo(() => why.state.answer?.citations.map((c) => c.id) ?? [], [why.state.answer]);

  const run = async () => {
    if (!ref.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.forget(ref.trim());
      setResult(r);
      bumpMemory();
      toast({
        tone: r.verified_gone ? 'success' : 'error',
        title: r.verified_gone ? `Forgot ${ref.trim()} · verified gone` : `Forget of ${ref.trim()} not verified`,
        body: r.event?.summary,
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {forgetTarget.open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-4 pt-[12vh] backdrop-blur-[3px]"
          onMouseDown={(e) => e.target === e.currentTarget && closeForget()}
        >
          <motion.div
            role="dialog"
            aria-label="Forget a memory source"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="glass-strong w-full max-w-[520px] rounded-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-300">
                <Eraser size={16} />
              </div>
              <div className="flex-1">
                <div className="text-[14px] font-semibold tracking-tight text-zinc-100">Forget a memory source</div>
                <div className="text-[12px] text-zinc-500">Hard delete from graph and vectors, then prove it with three probes.</div>
              </div>
              <button aria-label="Close" onClick={closeForget} className="rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-100">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3 p-5">
              {cited.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[11px] font-medium text-zinc-500">Cited in the current answer</div>
                  <div className="flex flex-wrap gap-1.5">
                    {cited.map((c) => (
                      <RefChip key={c} refId={c} active={ref === c} onClick={() => setRef(c)} />
                    ))}
                  </div>
                </div>
              )}
              <label className="block">
                <div className="mb-1.5 text-[11px] font-medium text-zinc-500">Source ref</div>
                <select
                  value={ref}
                  onChange={(e) => setRef(e.target.value)}
                  className="h-9 w-full rounded-lg border border-white/[0.09] bg-black/40 px-2.5 font-mono text-[12.5px] text-zinc-100 focus:border-rose-400/50 focus:outline-none"
                >
                  <option value="">Choose a source…</option>
                  {ref && !sources?.some((d) => d.docs.some((x) => x.ref === ref)) && <option value={ref}>{ref}</option>}
                  {(sources ?? []).map((ds) => (
                    <optgroup key={ds.name} label={ds.name}>
                      {ds.docs.map((d) => (
                        <option key={d.ref} value={d.ref} disabled={d.forgotten}>
                          {d.ref} · {d.title}
                          {d.forgotten ? ' (forgotten)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {error && <ErrorState compact message={error} onRetry={run} />}
              {result && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-medium text-zinc-500">
                      Verification probes · removed {Array.isArray(result.removed) ? result.removed.length : String(result.removed)}
                    </div>
                    {result.verified_gone ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-300 shadow-[0_0_18px_-4px_#34d399]">
                        <ShieldCheck size={13} /> verified gone ✓
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/30 bg-rose-500/10 px-2 py-0.5 text-[11.5px] font-semibold text-rose-300">
                        <XCircle size={13} /> still recallable
                      </span>
                    )}
                  </div>
                  {(result.probes ?? []).map((p, i) => {
                    const Icon = PROBE_ICON[p.mode] ?? Search;
                    const ok = p.hits === 0;
                    return (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 + i * 0.12 }}
                        className={cx(
                          'flex items-center gap-2.5 rounded-lg border px-3 py-2',
                          ok ? 'border-emerald-400/20 bg-emerald-400/[0.05]' : 'border-rose-400/25 bg-rose-500/[0.06]',
                        )}
                      >
                        <Icon size={14} className={ok ? 'text-emerald-300' : 'text-rose-300'} />
                        <span className="w-12 font-mono text-[11px] uppercase text-zinc-400">{p.mode}</span>
                        <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-zinc-300" title={p.sample ?? p.query}>
                          {p.query}
                        </span>
                        <span className={cx('font-mono text-[11.5px] tabular', ok ? 'text-emerald-300' : 'text-rose-300')}>
                          {p.hits} hits
                        </span>
                        {ok ? <CheckCircle2 size={15} className="text-emerald-300" /> : <XCircle size={15} className="text-rose-300" />}
                      </motion.div>
                    );
                  })}
                </motion.div>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] px-5 py-3.5">
              <span className="text-[11.5px] text-zinc-500">Writes an audit event. Cannot be undone.</span>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={closeForget}>
                  {result ? 'Done' : 'Cancel'}
                </Button>
                <Button variant="danger" disabled={!ref.trim() || busy} onClick={run}>
                  {busy ? <Spinner size={12} /> : <Eraser size={13} />} Forget {ref ? <span className="font-mono">{ref}</span> : 'source'}
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-10 right-4 z-[60] flex w-[360px] flex-col gap-2" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const color = t.tone === 'error' ? '#fb7185' : t.tone === 'memory' ? '#f472b6' : t.tone === 'success' ? '#34d399' : '#a78bfa';
          const Icon = t.tone === 'error' ? XCircle : t.tone === 'memory' ? Sparkles : t.tone === 'success' ? CheckCircle2 : Info;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="glass-strong pointer-events-auto relative overflow-hidden rounded-xl p-3 pr-8"
            >
              <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
              <div className="flex items-start gap-2.5">
                <Icon size={16} style={{ color }} className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-zinc-100">{t.title}</div>
                  {t.body && <div className="mt-0.5 text-[12px] leading-relaxed text-zinc-400">{t.body}</div>}
                </div>
              </div>
              <button aria-label="Dismiss" onClick={() => dismissToast(t.id)} className="absolute right-2 top-2 text-zinc-600 hover:text-zinc-200">
                <X size={13} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
