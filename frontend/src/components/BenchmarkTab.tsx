import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, FlaskConical, Play, Square, Trophy, X } from 'lucide-react';
import { api, ApiError, errorMessage, isAbort } from '../api';
import { MODE_META, withAlpha } from '../lib/colors';
import { fmtInt, fmtMs, fmtTime, prefersReducedMotion, timeAgo } from '../lib/format';
import type { ArmResult, ArmSummary, BenchResult, RecallMode } from '../types';
import { Button, EmptyState, ErrorState, RefChip, SectionLabel, Spinner, cx, useElapsed } from './ui';

const ARMS: RecallMode[] = ['off', 'vector', 'graph'];
const ARM_CAPTION: Record<RecallMode, string> = {
  off: 'No memory · code only',
  vector: 'Vector RAG · k = 5',
  graph: 'WhyGraph · graph recall',
};
const MULTI = /multi|hop/i;

const TYPE_COLOR: Record<string, string> = {
  single: '#a1a1aa',
  '2-hop': '#38bdf8',
  'multi-hop': '#a78bfa',
  stale: '#f472b6',
  'dead-end': '#fbbf24',
  real: '#fb923c',
  abstain: '#94a3b8',
};

function normalize(r: BenchResult): BenchResult {
  const results = Array.isArray(r?.results) ? r.results.map((x) => ({ ...x, arms: x.arms ?? {} })) : [];
  return {
    ...r,
    n: typeof r?.n === 'number' ? r.n : results.length,
    arms: Array.isArray(r?.arms) && r.arms.length ? r.arms : ARMS,
    results,
    summary: r?.summary ?? {},
  };
}

/** Use the server summary when present, otherwise derive it from the per-question results. */
function summarize(b: BenchResult, arm: RecallMode): ArmSummary {
  const s = b.summary?.[arm];
  if (s) return s;
  const rows = b.results.flatMap((x) => (x.arms[arm] ? [{ type: x.type, r: x.arms[arm] as ArmResult }] : []));
  const ms = rows.map((x) => x.r.ms).sort((a, c) => a - c);
  const multi = rows.filter((x) => MULTI.test(x.type ?? ''));
  return {
    hits: rows.filter((x) => x.r.hit).length,
    multihop_hits: multi.filter((x) => x.r.hit).length,
    multihop_total: multi.length,
    median_ms: ms.length ? ms[Math.floor(ms.length / 2)] : 0,
  };
}

function useCountUp(target: number, durationMs = 1100): number {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    if (prefersReducedMotion() || start === target) {
      from.current = target;
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const cur = start + (target - start) * (1 - Math.pow(1 - p, 3));
      from.current = cur;
      setV(cur);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return v;
}

function ArmCard({ arm, s, n, index }: { arm: RecallMode; s: ArmSummary; n: number; index: number }) {
  const meta = MODE_META[arm];
  const hero = arm === 'graph';
  const hits = useCountUp(s.hits);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.07 * index, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
      title={meta.hint}
      className="relative overflow-hidden rounded-xl border p-3"
      style={{
        borderColor: withAlpha(meta.color, hero ? 0.5 : 0.14),
        background: hero
          ? `linear-gradient(180deg, ${withAlpha(meta.color, 0.17)}, ${withAlpha(meta.color, 0.03)})`
          : 'rgba(255,255,255,0.025)',
        boxShadow: hero
          ? `0 0 44px -14px ${withAlpha(meta.color, 0.8)}, inset 0 1px 0 rgba(255,255,255,0.08)`
          : 'inset 0 1px 0 rgba(255,255,255,0.04)',
      }}
    >
      {hero && <div className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full blur-2xl" style={{ background: withAlpha(meta.color, 0.35) }} />}
      <div className="relative flex items-center justify-between gap-1">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em]" style={{ color: meta.color }}>
          {meta.label}
        </span>
        {hero && <Trophy size={12} style={{ color: meta.color }} aria-label="Best arm" />}
      </div>
      <div className="relative mt-2 flex items-baseline gap-0.5 font-mono tabular">
        <span className={cx('font-semibold leading-none tracking-tight', hero ? 'text-[32px] text-white' : 'text-[26px] text-zinc-200')}>
          {Math.round(hits)}
        </span>
        <span className="text-[13px] text-zinc-500">/{n}</span>
      </div>
      <div className="relative mt-1 truncate text-[10.5px] text-zinc-500">{ARM_CAPTION[arm]}</div>
      <div className="relative mt-2.5 space-y-1 border-t border-white/[0.06] pt-2 font-mono text-[10.5px] tabular text-zinc-300">
        <div className="flex justify-between">
          <span className="text-zinc-500">multi-hop</span>
          <span>
            {s.multihop_hits}/{s.multihop_total}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">p50</span>
          <span>{fmtMs(s.median_ms)}</span>
        </div>
      </div>
    </motion.div>
  );
}

function Bars({ title, rows }: { title: string; rows: { arm: RecallMode; pct: number; text: string }[] }) {
  return (
    <div>
      <SectionLabel>{title}</SectionLabel>
      <div className="space-y-1.5">
        {rows.map(({ arm, pct, text }, i) => {
          const meta = MODE_META[arm];
          return (
            <div key={arm} className="grid grid-cols-[48px_1fr_56px] items-center gap-2">
              <span className="text-[11px] text-zinc-400">{meta.label}</span>
              <div className="h-2 overflow-hidden rounded-full bg-white/[0.05]">
                <motion.div
                  className="h-full rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                  transition={{ duration: 0.9, delay: 0.12 + i * 0.08, ease: [0.2, 0.8, 0.2, 1] }}
                  style={{
                    background: `linear-gradient(90deg, ${withAlpha(meta.color, 0.45)}, ${meta.color})`,
                    boxShadow: arm === 'graph' ? `0 0 12px ${withAlpha(meta.color, 0.6)}` : undefined,
                  }}
                />
              </div>
              <span className="text-right font-mono text-[11px] tabular text-zinc-300">{text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HitCell({ result }: { result?: ArmResult }) {
  if (!result) return <span className="flex h-6 w-9 items-center justify-center text-[11px] text-zinc-600">–</span>;
  return (
    <span
      aria-label={result.hit ? 'hit' : 'miss'}
      className={cx(
        'flex h-6 w-9 items-center justify-center rounded-md',
        result.hit ? 'bg-emerald-400/10 text-emerald-300' : 'bg-rose-500/12 text-rose-300',
      )}
    >
      {result.hit ? <Check size={13} strokeWidth={2.6} /> : <X size={13} strokeWidth={2.6} />}
    </span>
  );
}

function TypeChip({ type }: { type: string }) {
  const c = TYPE_COLOR[type] ?? '#a1a1aa';
  return (
    <span
      className="mt-1 inline-flex rounded px-1.5 py-px font-mono text-[9.5px] font-medium uppercase tracking-wider"
      style={{ color: c, background: withAlpha(c, 0.1), boxShadow: `inset 0 0 0 1px ${withAlpha(c, 0.22)}` }}
    >
      {type}
    </span>
  );
}

function ArmAnswer({ arm, res }: { arm: RecallMode; res?: ArmResult }) {
  if (!res) return null;
  const meta = MODE_META[arm];
  const cited = res.cited ?? [];
  return (
    <div className={cx('rounded-lg border p-2.5', res.hit ? 'border-white/[0.07] bg-black/20' : 'border-rose-400/25 bg-rose-500/[0.07]')}>
      <div className="mb-1 flex items-center gap-2 text-[10.5px]">
        <span className="font-semibold uppercase tracking-[0.12em]" style={{ color: meta.color }}>
          {meta.label}
        </span>
        <span className={cx('font-medium', res.hit ? 'text-emerald-300' : 'text-rose-300')}>{res.hit ? 'hit' : 'miss'}</span>
        <span className="ml-auto font-mono tabular text-zinc-500">
          {fmtMs(res.ms)}
          {res.context_tokens !== undefined && ` · ${fmtInt(res.context_tokens)} tok`}
        </span>
      </div>
      <p className={cx('whitespace-pre-wrap text-[12px] leading-relaxed', res.hit ? 'text-zinc-300' : 'text-rose-100/90')}>
        {res.answer || <em className="text-zinc-500">empty answer</em>}
      </p>
      {cited.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {cited.map((c) => (
            <RefChip key={c} refId={c} size="xs" />
          ))}
        </div>
      )}
    </div>
  );
}

function QuestionRow({
  r,
  arms,
  open,
  onToggle,
}: {
  r: BenchResult['results'][number];
  arms: RecallMode[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={cx('rounded-lg border transition-colors', open ? 'border-white/[0.1] bg-white/[0.03]' : 'border-transparent hover:bg-white/[0.025]')}>
      <button onClick={onToggle} aria-expanded={open} className="grid w-full grid-cols-[34px_1fr_auto] items-start gap-2 px-2 py-2 text-left">
        <span className="pt-px font-mono text-[11px] text-zinc-500">{r.id}</span>
        <span className="min-w-0">
          <span className="line-clamp-2 block text-[12px] leading-snug text-zinc-200">{r.question}</span>
          {r.type && <TypeChip type={r.type} />}
        </span>
        <span className="flex items-center gap-1">
          {arms.map((a) => (
            <HitCell key={a} result={r.arms[a]} />
          ))}
          <ChevronDown size={13} className={cx('ml-0.5 text-zinc-500 transition-transform duration-200', open && 'rotate-180')} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-2 px-2 pb-2.5">
              {arms.map((a) => (
                <ArmAnswer key={a} arm={a} res={r.arms[a]} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Results({ bench, open, setOpen }: { bench: BenchResult; open: string | null; setOpen: (id: string | null) => void }) {
  const arms = ARMS.filter((a) => bench.arms.includes(a) || bench.summary[a]);
  const shown = arms.length ? arms : ARMS;
  const sums = shown.map((a) => ({ arm: a, s: summarize(bench, a) }));
  const n = bench.n || bench.results.length;
  const maxMs = Math.max(1, ...sums.map((x) => x.s.median_ms || 0));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2">
        {sums.map(({ arm, s }, i) => (
          <ArmCard key={arm} arm={arm} s={s} n={n} index={i} />
        ))}
      </div>
      <Bars title="Hit rate" rows={sums.map(({ arm, s }) => ({ arm, pct: n ? (s.hits / n) * 100 : 0, text: `${s.hits}/${n}` }))} />
      <Bars
        title="Multi-hop · answer spans several documents"
        rows={sums.map(({ arm, s }) => ({
          arm,
          pct: s.multihop_total ? (s.multihop_hits / s.multihop_total) * 100 : 0,
          text: `${s.multihop_hits}/${s.multihop_total}`,
        }))}
      />
      <Bars title="Median latency" rows={sums.map(({ arm, s }) => ({ arm, pct: (s.median_ms / maxMs) * 100, text: fmtMs(s.median_ms) }))} />
      <div>
        <SectionLabel right={<span className="text-[10.5px] text-zinc-600">click a row for answers</span>}>Per question</SectionLabel>
        {bench.results.length === 0 ? (
          <div className="rounded-lg border border-white/[0.06] px-3 py-4 text-center text-[12px] text-zinc-500">The run returned no per-question rows.</div>
        ) : (
          <>
            <div className="grid grid-cols-[34px_1fr_auto] gap-2 px-2 pb-1">
              <span />
              <span />
              <span className="flex items-center gap-1 pr-[17px]">
                {shown.map((a) => (
                  <span key={a} className="w-9 text-center text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: MODE_META[a].color }}>
                    {a === 'vector' ? 'Vec' : MODE_META[a].label}
                  </span>
                ))}
              </span>
            </div>
            <div className="space-y-0.5">
              {bench.results.map((r) => (
                <QuestionRow key={r.id} r={r} arms={shown} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SkeletonResults() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-[118px] rounded-xl" />
        ))}
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-3" style={{ width: `${90 - i * 18}%` }} />
      ))}
      <div className="space-y-2 pt-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-10 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function BenchmarkTab({ active }: { active: boolean }) {
  const [bench, setBench] = useState<BenchResult | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'empty' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [runStart, setRunStart] = useState<number | undefined>(undefined);
  const [runError, setRunError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const loaded = useRef(false);
  const elapsed = useElapsed(runStart, running);

  const load = useCallback(() => {
    setStatus('loading');
    setError(null);
    api
      .benchLast()
      .then((r) => {
        setBench(normalize(r));
        setStatus('ready');
      })
      .catch((e) => {
        if (isAbort(e)) return;
        if (e instanceof ApiError && e.status === 404) {
          setStatus('empty');
          return;
        }
        setError(errorMessage(e));
        setStatus('error');
      });
  }, []);

  useEffect(() => {
    if (active && !loaded.current) {
      loaded.current = true;
      load();
    }
  }, [active, load]);

  useEffect(() => () => ctrl.current?.abort(), []);

  const run = useCallback(async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setRunning(true);
    setRunError(null);
    setRunStart(performance.now());
    try {
      const r = await api.benchRun(c.signal);
      if (c.signal.aborted) return;
      setBench(normalize(r));
      setStatus('ready');
      setOpen(null);
    } catch (e) {
      if (!isAbort(e)) setRunError(errorMessage(e));
    } finally {
      if (ctrl.current === c) {
        ctrl.current = null;
        setRunning(false);
      }
    }
  }, []);

  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setRunning(false);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-4 pb-3 pt-3.5">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold tracking-tight text-zinc-100">Benchmark</h2>
          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
            {bench ? (
              <>
                n = {bench.n} · sample data
                {bench.ran_at && (
                  <>
                    {' '}
                    · ran {timeAgo(bench.ran_at)} <span className="text-zinc-600">({fmtTime(bench.ran_at)})</span>
                  </>
                )}
              </>
            ) : (
              'Off vs Vector vs Graph · same corpus, same model'
            )}
          </p>
        </div>
        {running ? (
          <div className="flex shrink-0 items-center gap-2">
            <span className="flex items-center gap-1.5 font-mono text-[11.5px] tabular text-zinc-300">
              <Spinner size={12} /> {elapsed.toFixed(1)}s
            </span>
            <Button size="sm" variant="subtle" onClick={cancel}>
              <Square size={10} fill="currentColor" /> Cancel
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="primary" onClick={() => void run()} className="shrink-0">
            <Play size={12} fill="currentColor" /> Run benchmark
          </Button>
        )}
      </header>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-3.5">
        <div className="space-y-3">
          <AnimatePresence>
            {running && (
              <motion.div
                key="running"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="relative overflow-hidden rounded-xl border border-violet-400/20 bg-violet-500/[0.06] px-3 py-2.5"
              >
                <div className="flex items-center gap-2 text-[12px] text-violet-100">
                  <Spinner size={12} />
                  <span className="font-medium">Running {bench?.n ?? 10} questions × 3 arms…</span>
                  <span className="ml-auto font-mono text-[11px] tabular text-violet-200/70">{elapsed.toFixed(1)}s</span>
                </div>
                <div className="mt-1 text-[11px] text-zinc-400">
                  {bench
                    ? `Last completed run shown${bench.ran_at ? ` (${fmtTime(bench.ran_at)})` : ''} until this one finishes. Usually 20–90 s.`
                    : 'Usually 20–90 s. Each arm uses the same corpus, embeddings and model.'}
                </div>
                <div className="absolute inset-x-0 bottom-0 h-px overflow-hidden">
                  <div className="skeleton h-px w-full" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {runError && <ErrorState compact message={runError} onRetry={() => void run()} />}

          {bench ? (
            <Results bench={bench} open={open} setOpen={setOpen} />
          ) : status === 'loading' || (running && !bench) ? (
            <SkeletonResults />
          ) : status === 'error' ? (
            <ErrorState message={error ?? 'Could not load the last benchmark run.'} onRetry={load} />
          ) : status === 'empty' ? (
            <EmptyState
              icon={<FlaskConical size={20} />}
              title="No benchmark run yet"
              body="Ten gold questions run through three arms (Off, Vector and Graph) on the same corpus and model. It takes 20–90 s."
              action={
                <Button variant="primary" onClick={() => void run()}>
                  <Play size={12} fill="currentColor" /> Run benchmark
                </Button>
              }
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
