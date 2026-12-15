import { useMemo, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Brain,
  Check,
  Database,
  Eraser,
  GitBranch,
  History,
  ListTree,
  MessageSquareWarning,
  Search,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { MODE_META, kindColor, kindFromRef, kindLabel, opColor, withAlpha } from '../lib/colors';
import { fmtDate, fmtMs } from '../lib/format';
import { useApp } from '../state';
import type { Answer, Citation, CorrectResult, RecallMode, TraceStep } from '../types';
import ForceGraph from './ForceGraph';
import { Button, EmptyState, ProvenanceBadge, RefChip, SectionLabel, Spinner, cx, useElapsed } from './ui';

const OP_ICON: Record<string, typeof Search> = {
  recall: Search,
  remember: Database,
  improve: Sparkles,
  forget: Eraser,
  llm: Bot,
  guard: ShieldCheck,
  route: GitBranch,
};

export function TraceList({ steps, onOpen }: { steps: TraceStep[]; onOpen?: () => void }) {
  const total = steps.reduce((a, s) => a + (s.ms || 0), 0);
  if (!steps.length) return null;
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/25 p-2.5">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
          <Brain size={12} className="text-[var(--accent)]" /> Recall trace
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10.5px] text-zinc-500 tabular">{fmtMs(total)}</span>
          {onOpen && (
            <button
              onClick={onOpen}
              className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-300 hover:bg-white/[0.08]"
            >
              <ListTree size={11} /> Memory Trace
            </button>
          )}
        </div>
      </div>
      <ol className="space-y-0.5">
        {steps.map((s, i) => {
          const Icon = OP_ICON[s.op] ?? Sparkles;
          const c = opColor(s.op);
          return (
            <motion.li
              key={i}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.09, duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
              className="group flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-white/[0.03]"
            >
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                style={{ background: withAlpha(c, 0.14), color: c, boxShadow: `inset 0 0 0 1px ${withAlpha(c, 0.3)}` }}
              >
                <Icon size={11} />
              </span>
              <span className="font-mono text-[10.5px] uppercase tracking-wide" style={{ color: c }}>
                {s.op}
              </span>
              <span className="min-w-0 flex-1 truncate text-[12px] text-zinc-300" title={s.detail ?? s.label}>
                {s.label}
                {s.dataset && <span className="ml-1.5 font-mono text-[10.5px] text-zinc-500">{s.dataset}</span>}
                {s.detail && <span className="ml-1.5 text-zinc-500">· {s.detail}</span>}
              </span>
              <span className="shrink-0 font-mono text-[10.5px] text-zinc-500 tabular">{fmtMs(s.ms)}</span>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

function isRefLike(p: string, known: Set<string>): boolean {
  return (
    known.has(p) ||
    /^[A-Za-z]{1,8}-[A-Za-z0-9][A-Za-z0-9._-]*$/.test(p) ||
    /^[0-9a-f]{7,40}$/i.test(p) ||
    /^cp-[a-z0-9]+$/i.test(p)
  );
}

/** Turn inline refs like [INC-214] or [ADR-007, cp-7f3e] into links that render as citation chips. */
export function linkifyRefs(md: string, known: Set<string>): string {
  return md.replace(/\[([^[\]\n]{2,80})\](?!\()/g, (m, inner: string) => {
    const parts = inner.split(/\s*[,;]\s*/).filter(Boolean);
    if (!parts.length || !parts.every((p) => isRefLike(p.trim(), known))) return m;
    return parts.map((p) => `[${p.trim()}](#ref:${encodeURIComponent(p.trim())})`).join(' ');
  });
}

export function AnswerMarkdown({
  text,
  citations,
  activeRef,
  onRef,
}: {
  text: string;
  citations: Citation[];
  activeRef?: string | null;
  onRef?: (ref: string) => void;
}) {
  const known = useMemo(() => new Set(citations.map((c) => c.id)), [citations]);
  const kinds = useMemo(() => new Map(citations.map((c) => [c.id, c.kind])), [citations]);
  const md = useMemo(() => linkifyRefs(text, known), [text, known]);
  return (
    <div className="answer-md text-[13.5px] text-zinc-300">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            if (href?.startsWith('#ref:')) {
              const ref = decodeURIComponent(href.slice(5));
              return (
                <RefChip
                  refId={ref}
                  kind={kinds.get(ref) ?? kindFromRef(ref)}
                  active={activeRef === ref}
                  onClick={(e) => {
                    e.preventDefault();
                    onRef?.(ref);
                  }}
                />
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {md}
      </ReactMarkdown>
    </div>
  );
}

export function CitationCard({ c, active, onClick, index = 0 }: { c: Citation; active?: boolean; onClick?: () => void; index?: number }) {
  const color = kindColor(c.kind);
  return (
    <motion.button
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 + index * 0.05 }}
      onClick={onClick}
      className={cx(
        'group relative w-full overflow-hidden rounded-xl border p-3 pl-3.5 text-left transition-all',
        active ? 'border-white/20 bg-white/[0.06]' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/[0.14] hover:bg-white/[0.045]',
      )}
      style={active ? { boxShadow: `0 0 0 1px ${withAlpha(color, 0.35)}, 0 10px 30px -12px ${withAlpha(color, 0.5)}` } : undefined}
    >
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
      <div className="flex items-center gap-1.5">
        <RefChip refId={c.id} kind={c.kind} size="xs" />
        <span className="text-[10.5px] font-medium uppercase tracking-wider" style={{ color: withAlpha(color, 0.85) }}>
          {kindLabel(c.kind)}
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <ProvenanceBadge provenance={c.provenance} />
          {c.date && <span className="font-mono text-[10.5px] text-zinc-500">{fmtDate(c.date)}</span>}
        </span>
      </div>
      <div className="mt-1.5 text-[12.5px] font-medium leading-snug text-zinc-100">{c.title}</div>
      {c.snippet && <div className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-zinc-400">{c.snippet}</div>}
      {c.path && <div className="mt-1.5 truncate font-mono text-[10.5px] text-zinc-600">{c.path}</div>}
    </motion.button>
  );
}

export function LoadingRecall({ startedAt, mode, onCancel, label }: { startedAt?: number; mode: RecallMode; onCancel?: () => void; label?: string }) {
  const secs = useElapsed(startedAt, true);
  const meta = MODE_META[mode];
  const phase =
    mode === 'off'
      ? 'Code only → LLM'
      : mode === 'vector'
        ? 'Vector recall (k = 5) → LLM'
        : 'Graph completion → supersession closure → LLM';
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3" aria-live="polite">
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-black/25 p-3">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${meta.color}, transparent)` }}
        />
        <div className="flex items-center gap-3">
          <div className="relative flex h-9 w-9 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full opacity-20" style={{ background: meta.color }} />
            <span className="absolute inset-1 rounded-full border border-white/10" />
            <Spinner size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium text-zinc-100">{label ?? 'Recalling from memory…'}</div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-zinc-500">
              <span style={{ color: meta.color }}>{meta.label.toUpperCase()}</span>
              <span>·</span>
              <span className="truncate">{phase}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-[15px] font-medium text-zinc-200 tabular">{secs.toFixed(1)}s</div>
            {onCancel && (
              <button onClick={onCancel} className="mt-0.5 text-[11px] text-zinc-500 underline-offset-2 hover:text-zinc-200 hover:underline">
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="space-y-2 px-1">
        <div className="skeleton h-3 w-[92%]" />
        <div className="skeleton h-3 w-[78%]" />
        <div className="skeleton h-3 w-[85%]" />
        <div className="skeleton h-3 w-[54%]" />
      </div>
      <div className="skeleton h-[180px] w-full rounded-xl" />
    </motion.div>
  );
}

function Pill({ children, color }: { children: ReactNode; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-medium"
      style={{ color, background: withAlpha(color, 0.1), boxShadow: `inset 0 0 0 1px ${withAlpha(color, 0.25)}` }}
    >
      {children}
    </span>
  );
}

export default function AnswerView({ answer, question }: { answer: Answer; question: string }) {
  const { ensureSession, toast, openTrace, openForget, bumpMemory } = useApp();
  const [activeRef, setActiveRef] = useState<string | null>(null);
  const [rating, setRating] = useState<'up' | 'down' | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [correction, setCorrection] = useState('');
  const [busy, setBusy] = useState(false);
  const [fact, setFact] = useState<CorrectResult['fact'] | null>(null);

  const mode = answer.mode ?? (answer.memory === false ? 'off' : undefined);
  const activeCitation = answer.citations.find((c) => c.id === activeRef) ?? null;
  const kindsPresent = useMemo(
    () => [...new Set(answer.graph.nodes.map((n) => String(n.type).toLowerCase()))].slice(0, 8),
    [answer.graph.nodes],
  );

  const sendFeedback = async (r: 'up' | 'down') => {
    setRating(r);
    try {
      const session_id = await ensureSession();
      await api.feedback({ session_id, question, answer: answer.answer, rating: r });
      toast({ tone: 'info', title: r === 'up' ? 'Thanks. Marked helpful.' : 'Feedback recorded', body: r === 'down' ? 'Use “Correct this” to teach memory the right answer.' : undefined });
    } catch (e) {
      toast({ tone: 'error', title: 'Feedback failed', body: errorMessage(e) });
    }
  };

  const submitCorrection = async () => {
    if (!correction.trim()) return;
    setBusy(true);
    try {
      const session_id = await ensureSession();
      const r = await api.correct({ session_id, question, answer: answer.answer, correction: correction.trim() });
      setFact(r.fact);
      setCorrecting(false);
      setCorrection('');
      bumpMemory();
      toast({
        tone: 'memory',
        title: 'Memory improved',
        body: r.fact?.supersedes ? `New fact supersedes ${r.fact.supersedes}.` : (r.event?.summary ?? 'Correction remembered.'),
      });
    } catch (e) {
      toast({ tone: 'error', title: 'Correction failed', body: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const onRef = (ref: string) => setActiveRef((cur) => (cur === ref ? null : ref));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {mode && <Pill color={MODE_META[mode].color}>{MODE_META[mode].label.toUpperCase()} RECALL</Pill>}
        {answer.confidence && (
          <Pill color={answer.confidence === 'high' ? '#34d399' : answer.confidence === 'medium' ? '#fbbf24' : '#fb7185'}>
            {answer.confidence} confidence
          </Pill>
        )}
        <Pill color="#a1a1aa">{fmtMs(answer.latency_ms)}</Pill>
        <Pill color="#a1a1aa">{answer.citations.length} sources</Pill>
      </div>

      <TraceList steps={answer.trace} onOpen={() => openTrace(answer.trace, question, answer)} />

      {answer.superseded && answer.superseded.length > 0 && (
        <div className="space-y-2">
          {answer.superseded.map((s, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 + i * 0.08 }}
              className="flex items-start gap-2.5 rounded-xl border border-pink-400/25 bg-pink-500/[0.07] p-3"
            >
              <History size={15} className="mt-0.5 shrink-0 text-pink-300" />
              <div className="text-[12.5px] leading-relaxed text-zinc-300">
                was <span className="font-mono text-zinc-500 line-through decoration-pink-400/60">{s.old}</span>
                {s.since && (
                  <>
                    {' '}until <span className="font-medium text-zinc-200">{fmtDate(s.since)}</span>
                  </>
                )}
                , now <span className="font-mono font-semibold text-pink-200">{s.new}</span>
                {s.ref && (
                  <span className="ml-1.5">
                    <RefChip refId={s.ref} kind="correction" size="xs" onClick={() => onRef(s.ref!)} />
                  </span>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {answer.empty ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.015]">
          <EmptyState
            compact
            icon={<MessageSquareWarning size={20} />}
            title="No memory behind this line"
            body={
              answer.answer
                ? answer.answer
                : 'Recall returned nothing for this code. No incident, decision or checkpoint references it, so WhyGraph abstains instead of guessing.'
            }
          />
        </div>
      ) : (
        <AnswerMarkdown text={answer.answer} citations={answer.citations} activeRef={activeRef} onRef={onRef} />
      )}

      <AnimatePresence>
        {activeCitation && (
          <motion.div
            key={activeCitation.id}
            initial={{ opacity: 0, y: -4, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -4, height: 0 }}
            className="overflow-hidden"
          >
            <div
              className="relative rounded-xl border p-3"
              style={{ borderColor: withAlpha(kindColor(activeCitation.kind), 0.3), background: withAlpha(kindColor(activeCitation.kind), 0.06) }}
            >
              <button aria-label="Close citation" onClick={() => setActiveRef(null)} className="absolute right-2 top-2 text-zinc-500 hover:text-zinc-200">
                <X size={13} />
              </button>
              <div className="flex items-center gap-1.5 pr-5">
                <RefChip refId={activeCitation.id} kind={activeCitation.kind} size="xs" />
                <ProvenanceBadge provenance={activeCitation.provenance} />
                <span className="truncate text-[12px] font-medium text-zinc-100">{activeCitation.title}</span>
              </div>
              <div className="mt-1.5 text-[12px] leading-relaxed text-zinc-300">“{activeCitation.snippet}”</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {answer.graph.nodes.length > 0 && (
        <div>
          <SectionLabel
            right={
              <div className="flex flex-wrap justify-end gap-x-2 gap-y-0.5">
                {kindsPresent.map((k) => (
                  <span key={k} className="flex items-center gap-1 text-[10px] text-zinc-500">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: kindColor(k) }} />
                    {kindLabel(k)}
                  </span>
                ))}
              </div>
            }
          >
            Memory behind this answer
          </SectionLabel>
          <div className="relative h-[260px] overflow-hidden rounded-xl border border-white/[0.07] bg-[radial-gradient(ellipse_at_center,rgba(124,92,255,0.08),transparent_70%)]">
            <ForceGraph
              graph={answer.graph}
              compact
              focusRef={activeRef}
              onNodeClick={(n) => {
                const c = answer.citations.find((x) => x.id === n.id || x.id === n.label);
                if (c) setActiveRef(c.id);
              }}
            />
            <div className="pointer-events-none absolute bottom-2 left-2.5 font-mono text-[10px] text-zinc-600">
              {answer.graph.nodes.length} nodes · {answer.graph.edges.length} edges
              {answer.graph.highlight?.length ? ` · path ${answer.graph.highlight.length}` : ''}
            </div>
          </div>
        </div>
      )}

      {answer.citations.length > 0 && (
        <div>
          <SectionLabel>Citations</SectionLabel>
          <div className="space-y-2">
            {answer.citations.map((c, i) => (
              <CitationCard key={c.id + i} c={c} index={i} active={activeRef === c.id} onClick={() => onRef(c.id)} />
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {fact && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-2.5 rounded-xl border border-pink-400/30 bg-pink-500/[0.08] p-3"
          >
            <Sparkles size={15} className="mt-0.5 shrink-0 text-pink-300" />
            <div className="min-w-0 text-[12.5px] text-zinc-300">
              <div className="font-semibold text-pink-200">Memory improved</div>
              <div className="mt-0.5">{fact.text}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-zinc-500">
                <RefChip refId={fact.id} kind="correction" size="xs" />
                {fact.supersedes && (
                  <>
                    <span>SUPERSEDES</span>
                    <RefChip refId={fact.supersedes} size="xs" />
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant={rating === 'up' ? 'primary' : 'ghost'} onClick={() => sendFeedback('up')} aria-label="Helpful">
            <ThumbsUp size={13} />
          </Button>
          <Button size="sm" variant={rating === 'down' ? 'danger' : 'ghost'} onClick={() => sendFeedback('down')} aria-label="Not helpful">
            <ThumbsDown size={13} />
          </Button>
          <div className="mx-1 h-4 w-px bg-white/10" />
          <Button size="sm" variant={correcting ? 'primary' : 'subtle'} onClick={() => setCorrecting((v) => !v)}>
            <Sparkles size={12} /> Correct this
          </Button>
          <Button size="sm" variant="subtle" onClick={() => openForget(answer.citations[0]?.id)}>
            <Trash2 size={12} /> Forget source…
          </Button>
        </div>
        <AnimatePresence>
          {correcting && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="pt-2.5">
                <textarea
                  autoFocus
                  value={correction}
                  onChange={(e) => setCorrection(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submitCorrection();
                  }}
                  rows={3}
                  placeholder="Outdated: the gateway timeout is 5s since 1 Dec (raised after the processor migration)."
                  className="w-full resize-none rounded-lg border border-white/[0.09] bg-black/30 p-2.5 text-[12.5px] text-zinc-100 placeholder:text-zinc-600 focus:border-[var(--accent)]/50 focus:outline-none"
                />
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[11px] text-zinc-500">Writes a new fact with a SUPERSEDES edge (remember + improve).</span>
                  <Button size="sm" variant="primary" disabled={busy || !correction.trim()} onClick={submitCorrection}>
                    {busy ? <Spinner size={12} /> : <Check size={12} />} Teach memory
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
