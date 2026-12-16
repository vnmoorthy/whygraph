import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Copy, FileCode2, FlaskConical, GitCommitHorizontal, Hammer, Lightbulb, Repeat2, Send, ShieldCheck, Star } from 'lucide-react';
import { api, errorMessage, isAbort } from '../api';
import { copyText, fmtDate } from '../lib/format';
import { questionText, useAnswerRunner, useApp } from '../state';
import type { Checkpoint, Provenance } from '../types';
import AnswerView, { LoadingRecall, SponsorTag } from './AnswerView';
import { Button, EmptyState, ErrorState, ProvenanceBadge, SectionLabel, cx } from './ui';

const QUICK = ['Why does WhyGraph use graph recall instead of vector search?', 'What did the team try first, and what changed?'];

function provenanceOf(c: Checkpoint): Provenance | undefined {
  return c.provenance ?? (c.source === 'entire' ? 'real' : c.source === 'sample' ? 'sample' : undefined);
}

function DecisionPanel({ cp, onAsk }: { cp: Checkpoint; onAsk: (q: string) => void }) {
  const { toast } = useApp();
  const cmd = `entire checkpoint explain ${cp.id}`;
  const sections = [
    { key: 'Tried', text: cp.tried, Icon: FlaskConical, color: '#fb7185' },
    { key: 'Learned', text: cp.learned, Icon: Lightbulb, color: '#fbbf24' },
    { key: 'Changed', text: cp.changed, Icon: Repeat2, color: '#34d399' },
  ];
  const copy = async () => {
    const ok = await copyText(cmd);
    toast(ok ? { tone: 'success', title: 'Copied CLI command', body: cmd } : { tone: 'error', title: 'Copy failed', body: cmd });
  };
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
      aria-label="Decision checkpoint"
      className="relative rounded-2xl p-px shadow-[0_0_50px_-18px_rgba(251,191,36,0.55)]"
      style={{ background: 'linear-gradient(135deg, rgba(251,191,36,0.6), rgba(124,92,255,0.35) 45%, rgba(34,211,238,0.25))' }}
    >
      <div className="relative overflow-hidden rounded-[15px] bg-[var(--surface-raised)] p-3.5">
        <div className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="relative flex items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300 shadow-[0_0_20px_-4px_#fbbf24]">
            <Star size={15} fill="currentColor" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-300">Decision</span>
              <ProvenanceBadge provenance={provenanceOf(cp)} />
              {cp.date && <span className="font-mono text-[10.5px] text-zinc-500">{fmtDate(cp.date)}</span>}
            </div>
            <h3 className="mt-1 text-[14px] font-semibold leading-snug tracking-tight text-zinc-50">{cp.title}</h3>
            <div className="mt-0.5 font-mono text-[11px] text-zinc-500">{cp.id}</div>
          </div>
        </div>

        <div className="relative mt-3 space-y-1.5">
          {sections.map(({ key, text, Icon, color }, i) => (
            <motion.div
              key={key}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.12 + i * 0.08 }}
              className="grid grid-cols-[78px_1fr] gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5"
            >
              <div className="flex items-center gap-1.5 self-start text-[11.5px] font-semibold" style={{ color }}>
                <Icon size={13} /> {key}
              </div>
              <p className="text-[12px] leading-relaxed text-zinc-300">{text || <span className="text-zinc-600">Not recorded in this checkpoint.</span>}</p>
            </motion.div>
          ))}
        </div>

        <code className="relative mt-3 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap rounded-lg border border-white/[0.07] bg-black/40 px-2.5 py-1.5 font-mono text-[11px] text-zinc-300">
          <span className="select-none text-zinc-600">$</span>
          {cmd}
        </code>
        <div className="relative mt-2 flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="subtle" onClick={() => void copy()}>
            <Copy size={12} /> Copy CLI command
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onAsk(`Explain the decision in checkpoint ${cp.id}: what was tried, what was learned, and what changed?`)}>
            Ask about this decision <ArrowUpRight size={12} />
          </Button>
        </div>
      </div>
    </motion.section>
  );
}

function TimelineItem({ cp, index, last, onAsk }: { cp: Checkpoint; index: number; last: boolean; onAsk: (q: string) => void }) {
  const prov = provenanceOf(cp);
  const real = prov === 'real';
  return (
    <motion.li
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.04, duration: 0.3 }}
      className="relative pb-2 pl-7"
    >
      {!last && <span className="absolute bottom-0 left-[9px] top-6 w-px bg-gradient-to-b from-white/15 to-white/[0.04]" aria-hidden />}
      <span
        className={cx(
          'absolute left-0 top-2 flex h-[19px] w-[19px] items-center justify-center rounded-full border',
          cp.decision
            ? 'border-amber-300/60 bg-amber-400/20 text-amber-300 shadow-[0_0_12px_#fbbf24]'
            : real
              ? 'border-amber-300/40 bg-[var(--surface-raised)] text-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.45)]'
              : 'border-white/15 bg-[var(--surface-raised)] text-zinc-500',
        )}
      >
        {cp.decision ? <Star size={10} fill="currentColor" /> : <GitCommitHorizontal size={11} />}
      </span>
      <div className="group rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 transition-colors hover:border-white/[0.1] hover:bg-white/[0.035]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] text-zinc-400">{cp.id}</span>
          <ProvenanceBadge provenance={prov} />
          {cp.decision && (
            <span className="inline-flex items-center gap-1 rounded-md border border-violet-400/30 bg-violet-400/10 px-1.5 py-px text-[10px] font-semibold text-violet-300">
              <Star size={9} fill="currentColor" /> decision
            </span>
          )}
          {cp.date && <span className="ml-auto font-mono text-[10.5px] text-zinc-500">{fmtDate(cp.date)}</span>}
        </div>
        <div className="mt-1 text-[12.5px] font-medium leading-snug text-zinc-100">{cp.title}</div>
        {cp.intent && (
          <div className="mt-0.5 text-[11.5px] leading-relaxed text-zinc-500">
            <span className="text-zinc-600">Intent · </span>
            {cp.intent}
          </div>
        )}
        {cp.files && cp.files.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {[...new Set(cp.files)].slice(0, 5).map((f) => (
              <span key={f} className="inline-flex items-center gap-1 rounded border border-white/[0.06] bg-black/30 px-1.5 py-px font-mono text-[10px] text-zinc-400">
                <FileCode2 size={10} /> {f}
              </span>
            ))}
            {cp.files.length > 5 && <span className="px-1 font-mono text-[10px] text-zinc-600">+{cp.files.length - 5}</span>}
          </div>
        )}
        <button
          onClick={() => onAsk(`What happened in checkpoint ${cp.id}, and what did the team learn?`)}
          className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-zinc-500 opacity-0 transition-opacity hover:text-zinc-200 focus:opacity-100 group-hover:opacity-100"
        >
          Ask about this checkpoint <ArrowUpRight size={11} />
        </button>
      </div>
    </motion.li>
  );
}

export default function BuildStoryTab({ active }: { active: boolean }) {
  const { ensureSession, mode, setLastLatency } = useApp();
  const runner = useAnswerRunner(ensureSession, mode, setLastLatency);
  const [cps, setCps] = useState<Checkpoint[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const loaded = useRef(false);
  const answerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    setStatus('loading');
    setError(null);
    api
      .checkpoints()
      .then((r) => {
        setCps(Array.isArray(r?.checkpoints) ? r.checkpoints : []);
        setStatus('ready');
      })
      .catch((e) => {
        if (isAbort(e)) return;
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

  const decision = useMemo(
    () => cps?.find((c) => c.decision) ?? cps?.find((c) => c.tried || c.learned || c.changed) ?? null,
    [cps],
  );
  const realCount = useMemo(() => (cps ?? []).filter((c) => provenanceOf(c) === 'real').length, [cps]);

  const { run } = runner;
  const ask = useCallback(
    (question: string) => {
      const t = question.trim();
      if (!t) return;
      void run({ kind: 'ask', question: t, scope: 'build' });
      window.requestAnimationFrame(() => answerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    },
    [run],
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(q);
  };

  const rs = runner.state;
  const loading = rs.status === 'loading';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-white/[0.06] px-4 pb-3 pt-3.5">
        <div className="flex items-center gap-2">
          <Hammer size={14} className="text-orange-300" />
          <h2 className="text-[14px] font-semibold tracking-tight text-zinc-100">Build story</h2>
          {cps && (
            <span className="ml-auto font-mono text-[10.5px] tabular text-zinc-500">
              {cps.length} checkpoints · <span className="text-amber-300/80">{realCount} real</span>
            </span>
          )}
        </div>
        <p className="mt-0.5 text-[11.5px] text-zinc-500">WhyGraph explains its own development from its Entire checkpoints.</p>
      </header>

      <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-3.5">
        <div className="relative overflow-hidden rounded-xl border border-emerald-300/20 bg-[linear-gradient(135deg,rgba(52,211,153,0.09),transparent_70%)] p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/12 text-emerald-300 ring-1 ring-emerald-300/25">
              <ShieldCheck size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold tracking-tight text-zinc-100">Secured with Snyk</div>
              <div className="text-[11px] text-zinc-500">WhyGraph’s own code and dependencies, scanned before the demo</div>
            </div>
            <SponsorTag name="Snyk" />
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-zinc-500">Snyk Code</div>
              <div className="mt-0.5 text-[16px] font-semibold tracking-tight text-emerald-300">0 issues</div>
              <div className="text-[10.5px] text-zinc-500">1 HIGH found and fixed</div>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-zinc-500">Snyk Open Source</div>
              <div className="mt-0.5 text-[16px] font-semibold tracking-tight text-emerald-300">0 vulnerable paths</div>
              <div className="text-[10.5px] text-zinc-500">in 155 dependencies</div>
            </div>
          </div>
        </div>
        {decision && <DecisionPanel cp={decision} onAsk={ask} />}

        <section>
          <SectionLabel>Ask WhyGraph about itself</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                disabled={loading}
                className="rounded-full border border-orange-300/20 bg-orange-400/[0.06] px-2.5 py-1 text-left text-[11.5px] text-orange-100/90 transition hover:border-orange-300/40 hover:bg-orange-400/[0.12] disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="mt-2 flex items-center gap-1.5">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ask about WhyGraph's own decisions…"
              aria-label="Ask about WhyGraph's build"
              className="h-8 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 text-[12.5px] text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-white/20"
            />
            <Button type="submit" size="sm" variant="primary" disabled={!q.trim() || loading}>
              <Send size={12} /> Ask
            </Button>
          </form>
          <div ref={answerRef} className="mt-3 scroll-mt-4">
            {rs.status === 'loading' && <LoadingRecall startedAt={rs.startedAt} mode={rs.mode} onCancel={runner.cancel} />}
            {rs.status === 'error' && (
              <ErrorState
                message={rs.error ?? 'Request failed'}
                onRetry={() => {
                  if (rs.query) void run(rs.query);
                }}
              />
            )}
            {rs.status === 'done' && rs.answer && <AnswerView answer={rs.answer} question={questionText(rs.query)} />}
          </div>
        </section>

        <section>
          <SectionLabel>Checkpoint timeline</SectionLabel>
          {status === 'loading' || status === 'idle' ? (
            <div className="space-y-2.5" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3">
                  <div className="skeleton mt-1 h-[19px] w-[19px] shrink-0 rounded-full" />
                  <div className="skeleton h-16 flex-1 rounded-xl" />
                </div>
              ))}
            </div>
          ) : status === 'error' ? (
            <ErrorState message={error ?? 'Could not load checkpoints.'} onRetry={load} />
          ) : cps && cps.length === 0 ? (
            <EmptyState
              compact
              tone="amber"
              icon={<GitCommitHorizontal size={20} />}
              title="No checkpoints yet"
              body="Enable Entire in this repo and commit. Each checkpoint shows up here with its prompts and reasoning."
            />
          ) : (
            <ol>
              {(cps ?? []).map((cp, i, arr) => (
                <TimelineItem key={cp.id} cp={cp} index={i} last={i === arr.length - 1} onAsk={ask} />
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
