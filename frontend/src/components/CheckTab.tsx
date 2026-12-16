import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, OctagonX, Radar, ShieldAlert, ShieldCheck, TriangleAlert, Wand2 } from 'lucide-react';
import { api, errorMessage, isAbort } from '../api';
import { isLight, withAlpha } from '../lib/colors';
import { fmtMs } from '../lib/format';
import { DEFAULT_FILE, DEFAULT_REPO, DEMO_LINE, useApp } from '../state';
import type { CheckResult, Verdict } from '../types';
import { ImpactPanel, SponsorTag, TraceList } from './AnswerView';
import ForceGraph from './ForceGraph';
import { Button, ErrorState, ProvenanceBadge, RefChip, SectionLabel, Segmented, Spinner, cx, useElapsed } from './ui';

const PLAN_EXAMPLES = [
  'Simplify payments/retry.ts: the retry loop looks redundant, remove it',
  'Add rate limiting with Redis locks',
  'Generate invoice PDFs with pdfkit',
  'Add a dark mode toggle to the dashboard',
];

const FALLBACK_DIFF = `--- a/payments/retry.ts
+++ b/payments/retry.ts
@@ -40,12 +40,3 @@
   const key = idempotencyKey(charge.orderId);

-  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
-    try {
-      return await submit(charge, key, GATEWAY_TIMEOUT_MS);
-    } catch (err) {
-      if (!isRetryable(err) || attempt === MAX_ATTEMPTS) throw err;
-      await sleep(backoffWithJitter(attempt));
-    }
-  }
-  throw new Error('retries exhausted');
+  // simplified: single attempt, the retry loop looked redundant
+  return submit(charge, key, GATEWAY_TIMEOUT_MS);
 }
`;

/** Build a real unified diff that deletes the retry loop starting at line 42 of the live file. */
export function buildRemoveLoopDiff(content: string, path: string): string | null {
  const lines = content.replace(/\n$/, '').split('\n');
  let start = lines.findIndex((l) => /for\s*\(\s*let\s+attempt/.test(l));
  if (start < 0 && /\bfor\b|\bwhile\b/.test(lines[DEMO_LINE - 1] ?? '')) start = DEMO_LINE - 1;
  if (start < 0) return null;
  let depth = 0;
  let end = -1;
  for (let i = start; i < lines.length && end < 0; i++) {
    for (const ch of lines[i]) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
  }
  if (end < 0) return null;
  const indent = lines[start].match(/^\s*/)?.[0] ?? '  ';
  const before = Math.max(0, start - 3);
  const after = Math.min(lines.length - 1, end + 3);
  const added = [`${indent}// simplified: single attempt, the retry loop looked redundant`];
  const oldCount = after - before + 1;
  const newCount = oldCount - (end - start + 1) + added.length;
  const out = [`--- a/${path}`, `+++ b/${path}`, `@@ -${before + 1},${oldCount} +${before + 1},${newCount} @@`];
  for (let i = before; i <= after; i++) {
    if (i === start) out.push(...added.map((a) => `+${a}`));
    if (i >= start && i <= end) out.push(`-${lines[i]}`);
    else out.push(` ${lines[i]}`);
  }
  return out.join('\n') + '\n';
}

const VERDICT: Record<Verdict, { color: string; icon: typeof ShieldCheck; tag: string }> = {
  STOP: {
    get color() {
      return isLight() ? '#e11d48' : '#fb7185';
    },
    icon: OctagonX,
    tag: 'Do not proceed',
  },
  CAUTION: {
    get color() {
      return isLight() ? '#b45309' : '#fbbf24';
    },
    icon: TriangleAlert,
    tag: 'Proceed with care',
  },
  CLEAR: {
    get color() {
      return isLight() ? '#047857' : '#34d399';
    },
    icon: ShieldCheck,
    tag: 'No precedent in memory',
  },
};

function normVerdict(v: string | undefined): Verdict {
  const u = (v ?? '').toUpperCase();
  if (u === 'STOP' || u === 'BLOCK') return 'STOP';
  if (u === 'CAUTION' || u === 'WARN') return 'CAUTION';
  return 'CLEAR';
}

export default function CheckTab({ active: _active }: { active: boolean }) {
  const { ensureSession, openTrace } = useApp();
  const [kind, setKind] = useState<'plan' | 'diff'>('plan');
  const [plan, setPlan] = useState('');
  const [diff, setDiff] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [agent, setAgent] = useState<{ file: string; removed: number } | null>(null);
  const [startedAt, setStartedAt] = useState<number | undefined>();
  const ctrl = useRef<AbortController | null>(null);
  const secs = useElapsed(startedAt, status === 'loading');

  const run = async (k: 'plan' | 'diff', input: string) => {
    if (!input.trim()) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setStatus('loading');
    setError(null);
    setStartedAt(performance.now());
    try {
      const session_id = await ensureSession();
      const r = await api.check({ input, kind: k, session_id }, c.signal);
      if (c.signal.aborted) return;
      setResult({ ...r, verdict: normVerdict(r.verdict), evidence: Array.isArray(r.evidence) ? r.evidence : [] });
      setStatus('done');
    } catch (e) {
      if (isAbort(e)) return;
      setError(errorMessage(e));
      setStatus('error');
    }
  };

  const simulate = async () => {
    setKind('diff');
    let d = FALLBACK_DIFF;
    try {
      const f = await api.file(DEFAULT_REPO, DEFAULT_FILE);
      d = buildRemoveLoopDiff(f.content, f.path || DEFAULT_FILE) ?? FALLBACK_DIFF;
    } catch {
      /* fall back to the canned diff */
    }
    setDiff(d);
    setAgent({ file: DEFAULT_FILE, removed: d.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---')).length });
    void run('diff', d);
  };

  const input = kind === 'plan' ? plan : diff;
  const v = result ? VERDICT[result.verdict] : null;

  return (
    <div className="scroll-thin h-full overflow-y-auto p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-[14px] font-semibold tracking-tight text-zinc-100">
            <Radar size={15} className="text-amber-300" /> Dead-End Radar
          </div>
          <div className="mt-0.5 text-[12px] text-zinc-500">Pre-flight check for humans and agents, before the edit.</div>
        </div>
        <Segmented
          size="sm"
          ariaLabel="Check input kind"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'plan', label: 'Plan' },
            { value: 'diff', label: 'Diff' },
          ]}
        />
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-black/30 transition-colors focus-within:border-[var(--accent)]/45">
        <textarea
          value={input}
          onChange={(e) => (kind === 'plan' ? setPlan(e.target.value) : setDiff(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void run(kind, input);
          }}
          rows={kind === 'plan' ? 3 : 9}
          spellCheck={false}
          placeholder={kind === 'plan' ? 'Describe what you’re about to do…' : 'Paste a unified diff…'}
          aria-label={kind === 'plan' ? 'Plan' : 'Unified diff'}
          className={cx(
            'w-full resize-none bg-transparent p-3 text-zinc-100 placeholder:text-zinc-600 focus:outline-none',
            kind === 'diff' ? 'font-mono text-[11.5px] leading-[18px]' : 'text-[13px]',
          )}
        />
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-2.5 py-2">
          {kind === 'diff' ? (
            <Button size="sm" variant="ghost" onClick={() => setDiff(FALLBACK_DIFF)}>
              Example diff
            </Button>
          ) : (
            <span className="text-[11px] text-zinc-600">⌘↵ to check</span>
          )}
          <Button size="sm" variant="primary" onClick={() => run(kind, input)} disabled={!input.trim() || status === 'loading'}>
            {status === 'loading' ? <Spinner size={12} /> : <Radar size={12} />} Check {kind}
          </Button>
        </div>
      </div>

      {kind === 'plan' && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {PLAN_EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => {
                setPlan(ex);
                void run('plan', ex);
              }}
              className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-left text-[11.5px] text-zinc-400 transition-colors hover:border-white/[0.16] hover:text-zinc-100"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      <button
        onClick={simulate}
        disabled={status === 'loading'}
        className="group relative mt-3 flex w-full items-center gap-3 overflow-hidden rounded-xl border border-amber-300/25 bg-[linear-gradient(135deg,rgba(251,191,36,0.10),rgba(251,113,133,0.06))] p-3 text-left transition-all hover:border-amber-300/45 disabled:opacity-60"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/25">
          <Bot size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-amber-100">Simulate agent edit</span>
          <span className="block truncate text-[11.5px] text-zinc-400">
            A coding agent deletes the loop at <span className="font-mono">retry.ts:{DEMO_LINE}</span>. Same endpoint the MCP tool calls.
          </span>
        </span>
        <Wand2 size={15} className="text-amber-300/70 transition-transform group-hover:rotate-12" />
      </button>

      <AnimatePresence>
        {agent && (status === 'loading' || status === 'done') && kind === 'diff' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 rounded-xl border border-white/[0.07] bg-black/45 p-3 font-mono text-[11.5px] leading-[19px]">
              <div className="text-zinc-500">
                <span className="text-amber-300">claude-code</span> ▸ edit <span className="text-zinc-200">{agent.file}</span>{' '}
                <span className="text-rose-300">−{agent.removed}</span>
              </div>
              <div className="text-zinc-500">
                <span className="text-violet-300">whygraph</span> ▸ why_guard(file, diff){' '}
                {status === 'loading' ? <span className="text-zinc-400">recalling… {secs.toFixed(1)}s</span> : <span className="text-zinc-300">→ {result?.verdict}</span>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-4">
        {status === 'loading' && !agent && (
          <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-black/25 p-4">
            <Spinner size={18} />
            <div className="flex-1 text-[13px] text-zinc-300">Searching memory for dead ends and fences…</div>
            <span className="font-mono text-[13px] text-zinc-400 tabular">{secs.toFixed(1)}s</span>
            <button onClick={() => { ctrl.current?.abort(); setStatus(result ? 'done' : 'idle'); }} className="text-[11.5px] text-zinc-500 hover:text-zinc-200">
              Cancel
            </button>
          </div>
        )}
        {status === 'error' && error && <ErrorState message={error} onRetry={() => run(kind, input)} />}
        {status === 'done' && result && v && (
          <motion.div key={result.summary + result.verdict} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
            <div
              className="relative overflow-hidden rounded-2xl border p-4"
              style={{
                borderColor: withAlpha(v.color, 0.35),
                background: `radial-gradient(120% 140% at 0% 0%, ${withAlpha(v.color, 0.18)}, ${withAlpha(v.color, 0.03)} 60%)`,
                boxShadow: `0 20px 60px -24px ${withAlpha(v.color, 0.6)}`,
              }}
            >
              <div className="flex items-center gap-3">
                <motion.span
                  initial={{ scale: 0.6, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 14 }}
                  className="flex h-11 w-11 items-center justify-center rounded-xl"
                  style={{ background: withAlpha(v.color, 0.16), color: v.color, boxShadow: `0 0 30px -6px ${v.color}` }}
                >
                  <v.icon size={24} />
                </motion.span>
                <div className="flex-1">
                  <div className="text-[26px] font-bold leading-none tracking-[-0.02em]" style={{ color: v.color }}>
                    {result.verdict}
                  </div>
                  <div className="mt-1 text-[11.5px] font-medium uppercase tracking-[0.12em] text-zinc-400">{v.tag}</div>
                </div>
                {result.latency_ms !== undefined && <span className="font-mono text-[11px] text-zinc-500">{fmtMs(result.latency_ms)}</span>}
              </div>
              {result.summary && <div className="mt-3 text-[13px] leading-relaxed text-zinc-200">{result.summary}</div>}
            </div>

            {result.evidence.length > 0 && (
              <div>
                <SectionLabel>Evidence from memory</SectionLabel>
                <div className="space-y-2">
                  {result.evidence.map((ev, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 + i * 0.08 }}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RefChip refId={ev.source} size="xs" />
                        {ev.checkpoint_id && (
                          <span className="inline-flex items-center gap-1">
                            <RefChip refId={ev.checkpoint_id} kind="checkpoint" size="xs" />
                            <SponsorTag name="Entire" className="border-amber-300/30 text-amber-300" />
                          </span>
                        )}
                        <span
                          className={cx(
                            'ml-auto rounded px-1.5 py-px font-mono text-[10px] font-semibold uppercase',
                            ev.trust === 'high' ? 'bg-emerald-400/10 text-emerald-300' : ev.trust === 'medium' ? 'bg-amber-400/10 text-amber-300' : 'bg-rose-500/10 text-rose-300',
                          )}
                        >
                          trust {ev.trust}
                        </span>
                        <ProvenanceBadge provenance={ev.provenance} />
                      </div>
                      <div className="mt-2 border-l-2 border-white/10 pl-2.5 text-[12.5px] italic leading-relaxed text-zinc-300">“{ev.quote}”</div>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            <ImpactPanel impact={result.impact} />

            {result.graph && result.graph.nodes?.length > 0 && (
              <div>
                <SectionLabel>Why the radar fired</SectionLabel>
                <div className="h-[220px] overflow-hidden rounded-xl border border-white/[0.07] bg-[radial-gradient(ellipse_at_center,rgba(251,113,133,0.06),transparent_70%)]">
                  <ForceGraph graph={{ ...result.graph, edges: result.graph.edges ?? [] }} compact />
                </div>
              </div>
            )}
            {result.trace && result.trace.length > 0 && (
              <TraceList steps={result.trace} onOpen={() => openTrace(result.trace ?? [], `Check · ${kind}`, result)} />
            )}
          </motion.div>
        )}
        {status === 'idle' && (
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-white/[0.08] p-3 text-[12px] text-zinc-500">
            <ShieldAlert size={14} className="shrink-0 text-zinc-600" />
            STOP fires only when memory holds a reverted or abandoned attempt, or an incident-caused decision on code the change deletes.
          </div>
        )}
      </div>
    </div>
  );
}
