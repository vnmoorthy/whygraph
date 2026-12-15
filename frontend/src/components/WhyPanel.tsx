import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, CornerDownLeft, RotateCw, Sparkles } from 'lucide-react';
import { MODE_META } from '../lib/colors';
import { DEFAULT_FILE, DEFAULT_REPO, DEMO_LINE, questionText, useApp } from '../state';
import type { RecallMode } from '../types';
import AnswerView, { LoadingRecall } from './AnswerView';
import { Button, EmptyState, ErrorState, IconButton, Kbd, Segmented } from './ui';

export const MODE_OPTIONS: { value: RecallMode; label: string; color: string; title: string }[] = (['off', 'vector', 'graph'] as RecallMode[]).map((m) => ({
  value: m,
  label: MODE_META[m].label,
  color: MODE_META[m].color,
  title: MODE_META[m].hint,
}));

const ASK_EXAMPLES = [
  'Who must sign off before changing the timeout in retryCharge?',
  'How many times does the charge path retry?',
  'Which incident explains the constant-time compare in webhook.ts?',
];

export default function WhyPanel() {
  const { why, mode, setMode, askWhy, askRepo, repo } = useApp();
  const [q, setQ] = useState('');
  const s = why.state;
  const query = s.query;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!q.trim()) return;
    askRepo(q.trim());
    setQ('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">
        {query && (
          <motion.div key={questionText(query)} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mb-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  {query.kind === 'why' ? 'Why does this exist?' : query.scope === 'build' ? 'Ask · build memory' : 'Ask · repo memory'}
                </div>
                {query.kind === 'why' ? (
                  <div className="mt-1 font-mono text-[13px] text-zinc-100">
                    {query.file}
                    <span className="text-[var(--accent)]">
                      :{query.line}
                      {query.line_end && query.line_end !== query.line ? `-${query.line_end}` : ''}
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-[14px] font-medium leading-snug tracking-tight text-zinc-100">{query.question}</div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Segmented size="sm" ariaLabel="Why panel recall mode" value={mode} options={MODE_OPTIONS} onChange={setMode} />
                <IconButton label="Ask again" onClick={() => why.rerun(mode)} disabled={s.status === 'loading'}>
                  <RotateCw size={13} />
                </IconButton>
              </div>
            </div>
            {query.kind === 'why' && query.codeText && (
              <pre className="scroll-thin mt-2 max-h-[88px] overflow-auto rounded-lg border border-white/[0.07] bg-black/35 px-3 py-2 font-mono text-[11.5px] leading-[18px] text-zinc-300">
                {query.codeText}
              </pre>
            )}
          </motion.div>
        )}

        {s.status === 'idle' && !query && (
          <EmptyState
            icon={<Sparkles size={20} />}
            title="Click any line. Get the why."
            body={
              <>
                git blame tells you who. WhyGraph recalls the incidents, decisions and agent checkpoints behind a line, with the path drawn as a
                graph.
              </>
            }
            action={
              <Button
                variant="primary"
                onClick={() =>
                  askWhy({
                    repo: DEFAULT_REPO,
                    file: DEFAULT_FILE,
                    line: DEMO_LINE,
                  })
                }
                disabled={repo !== DEFAULT_REPO}
              >
                Why is <span className="font-mono">retry.ts:{DEMO_LINE}</span> here? <ArrowRight size={13} />
              </Button>
            }
          />
        )}
        {s.status === 'loading' && <LoadingRecall startedAt={s.startedAt} mode={s.mode} onCancel={why.cancel} />}
        {s.status === 'error' && <ErrorState message={s.error ?? 'Unknown error'} onRetry={() => why.rerun(mode)} />}
        {s.status === 'done' && s.answer && <AnswerView key={`${s.startedAt ?? ''}${s.mode}${s.answer.latency_ms}`} answer={s.answer} question={questionText(query)} />}
      </div>

      <form onSubmit={submit} className="shrink-0 border-t border-white/[0.06] p-3">
        {s.status === 'idle' && !query && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {ASK_EXAMPLES.map((ex) => (
              <button
                type="button"
                key={ex}
                onClick={() => askRepo(ex)}
                className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-left text-[11.5px] text-zinc-400 transition-colors hover:border-white/[0.16] hover:text-zinc-100"
              >
                {ex}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-black/30 px-3 py-1.5 transition-colors focus-within:border-[var(--accent)]/50">
          <Sparkles size={14} className="shrink-0 text-[var(--accent)]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ask anything about this repo…"
            aria-label="Ask anything about this repo"
            className="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          />
          <Kbd>
            <CornerDownLeft size={10} />
          </Kbd>
        </div>
      </form>
    </div>
  );
}
