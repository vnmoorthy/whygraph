import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CornerDownLeft, FileCode2, LayoutPanelLeft, MessageSquare, Plus, Search, ToggleLeft } from 'lucide-react';
import { api } from '../api';
import { MODE_META } from '../lib/colors';
import { useApp, type TabId } from '../state';
import type { RecallMode } from '../types';
import { Kbd, cx } from './ui';

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  icon: typeof Search;
  run: () => void;
}

const TAB_LABEL: Record<TabId, string> = { why: 'Why', check: 'Check · Dead-End Radar', memory: 'Memory graph', bench: 'Benchmark', build: 'Build story' };

export default function CommandPalette() {
  const { paletteOpen, setPaletteOpen, setTab, setMode, newSession, setFile, repo, askRepo } = useApp();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const [files, setFiles] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
      } else if (e.key === 'Escape' && paletteOpen) setPaletteOpen(false);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [paletteOpen, setPaletteOpen]);

  useEffect(() => {
    if (!paletteOpen) return;
    setQ('');
    setIdx(0);
    window.setTimeout(() => input.current?.focus(), 20);
    api
      .tree(repo)
      .then((t) => setFiles((t.files ?? []).map((f) => f.path)))
      .catch(() => setFiles([]));
  }, [paletteOpen, repo]);

  const cmds = useMemo<Cmd[]>(() => {
    const close = (fn: () => void) => () => {
      fn();
      setPaletteOpen(false);
    };
    const base: Cmd[] = [
      ...(['why', 'check', 'memory', 'bench', 'build'] as TabId[]).map((t) => ({
        id: `tab-${t}`,
        label: `Go to ${TAB_LABEL[t]}`,
        icon: LayoutPanelLeft,
        run: close(() => setTab(t)),
      })),
      ...(['graph', 'vector', 'off'] as RecallMode[]).map((m) => ({
        id: `mode-${m}`,
        label: `Recall mode: ${MODE_META[m].label}`,
        hint: MODE_META[m].hint,
        icon: ToggleLeft,
        run: close(() => setMode(m)),
      })),
      { id: 'session', label: 'New session', hint: 'Clears short-term context; long-term memory persists', icon: Plus, run: close(() => void newSession()) },
      ...files.map((f) => ({ id: `file-${f}`, label: f, hint: 'Open file', icon: FileCode2, run: close(() => setFile(f)) })),
    ];
    const needle = q.trim().toLowerCase();
    const filtered = needle ? base.filter((c) => c.label.toLowerCase().includes(needle) || c.hint?.toLowerCase().includes(needle)) : base;
    if (needle.length > 2) {
      filtered.unshift({ id: 'ask', label: `Ask: “${q.trim()}”`, hint: 'Recall over repo memory', icon: MessageSquare, run: close(() => askRepo(q.trim())) });
    }
    return filtered.slice(0, 40);
  }, [q, files, setTab, setMode, newSession, setFile, askRepo, setPaletteOpen]);

  useEffect(() => setIdx(0), [q]);

  return (
    <AnimatePresence>
      {paletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/55 p-4 pt-[14vh] backdrop-blur-[3px]"
          onMouseDown={(e) => e.target === e.currentTarget && setPaletteOpen(false)}
        >
          <motion.div
            role="dialog"
            aria-label="Command palette"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 480, damping: 36 }}
            className="glass-strong w-full max-w-[560px] overflow-hidden rounded-2xl"
          >
            <div className="flex items-center gap-2.5 border-b border-white/[0.07] px-4">
              <Search size={15} className="text-zinc-500" />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setIdx((i) => Math.min(cmds.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    cmds[idx]?.run();
                  }
                }}
                placeholder="Jump to a file, switch mode, or ask a question…"
                aria-label="Command"
                className="h-12 flex-1 bg-transparent text-[14px] text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
              />
              <Kbd>esc</Kbd>
            </div>
            <div className="scroll-thin max-h-[380px] overflow-y-auto p-1.5">
              {cmds.length === 0 && <div className="px-3 py-6 text-center text-[12.5px] text-zinc-500">No matches</div>}
              {cmds.map((c, i) => (
                <button
                  key={c.id}
                  onMouseEnter={() => setIdx(i)}
                  onClick={c.run}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                    i === idx ? 'bg-white/[0.07] text-zinc-100' : 'text-zinc-400',
                  )}
                >
                  <c.icon size={14} className={i === idx ? 'text-[var(--accent)]' : 'text-zinc-600'} />
                  <span className={cx('min-w-0 flex-1 truncate text-[13px]', c.id.startsWith('file-') && 'font-mono text-[12.5px]')}>{c.label}</span>
                  {c.hint && <span className="hidden max-w-[220px] truncate text-[11px] text-zinc-600 sm:block">{c.hint}</span>}
                  {i === idx && <CornerDownLeft size={12} className="text-zinc-500" />}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
