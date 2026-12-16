import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, BookOpenText, FlaskConical, KeyRound, Maximize2, Minimize2, Network, PlugZap, Radar, RotateCw, Sparkles, X } from 'lucide-react';
import { fmtMs, shortId } from './lib/format';
import { AppProvider, useApp, type TabId } from './state';
import BenchmarkTab from './components/BenchmarkTab';
import BuildStoryTab from './components/BuildStoryTab';
import CheckTab from './components/CheckTab';
import CodeViewer from './components/CodeViewer';
import CommandPalette from './components/CommandPalette';
import LeftRail from './components/LeftRail';
import MemoryTab from './components/MemoryTab';
import { ForgetDialog, Toasts, TraceDrawer } from './components/Overlays';
import TopBar from './components/TopBar';
import WhyPanel from './components/WhyPanel';
import { cx } from './components/ui';

const TABS: { id: TabId; label: string; icon: typeof Sparkles }[] = [
  { id: 'why', label: 'Why', icon: Sparkles },
  { id: 'check', label: 'Check', icon: Radar },
  { id: 'memory', label: 'Memory', icon: Network },
  { id: 'bench', label: 'Bench', icon: FlaskConical },
  { id: 'build', label: 'Build story', icon: BookOpenText },
];

function RightPanel() {
  const { tab, setTab, panelWide, setPanelWide, why } = useApp();
  const [visited, setVisited] = useState<Set<TabId>>(new Set(['why']));
  useEffect(() => setVisited((v) => (v.has(tab) ? v : new Set(v).add(tab))), [tab]);

  return (
    <section className="glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl" aria-label="Memory panel">
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-white/[0.06] px-1.5" role="tablist">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cx(
                'relative flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[12.5px] font-medium transition-colors',
                active ? 'text-zinc-100' : 'text-zinc-500 hover:text-zinc-200',
              )}
            >
              <t.icon size={13} className={active ? 'text-[var(--accent)]' : undefined} />
              {t.label}
              {t.id === 'why' && why.state.status === 'loading' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent)]" />}
              {active && (
                <motion.span
                  layoutId="tab-underline"
                  className="absolute inset-x-2 -bottom-[7px] h-[2px] rounded-full bg-[linear-gradient(90deg,var(--accent),var(--accent-2))]"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
            </button>
          );
        })}
        <button
          onClick={() => setPanelWide(!panelWide)}
          aria-label={panelWide ? 'Collapse panel' : 'Expand panel'}
          title={panelWide ? 'Collapse panel' : 'Expand panel'}
          className="ml-auto rounded-md p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100"
        >
          {panelWide ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div className={cx('absolute inset-0', tab !== 'why' && 'hidden')}>
          <WhyPanel />
        </div>
        {visited.has('check') && (
          <div className={cx('absolute inset-0', tab !== 'check' && 'hidden')}>
            <CheckTab active={tab === 'check'} />
          </div>
        )}
        {visited.has('memory') && (
          <div className={cx('absolute inset-0', tab !== 'memory' && 'hidden')}>
            <MemoryTab active={tab === 'memory'} />
          </div>
        )}
        {visited.has('bench') && (
          <div className={cx('absolute inset-0', tab !== 'bench' && 'hidden')}>
            <BenchmarkTab active={tab === 'bench'} />
          </div>
        )}
        {visited.has('build') && (
          <div className={cx('absolute inset-0', tab !== 'build' && 'hidden')}>
            <BuildStoryTab active={tab === 'build'} />
          </div>
        )}
      </div>
    </section>
  );
}

function Banners() {
  const { mode, health, healthError, refreshHealth } = useApp();
  const [llmDismissed, setLlmDismissed] = useState(false);
  const llmMissing = !!health && health.llm_configured === false && !llmDismissed;
  return (
    <AnimatePresence initial={false}>
      {healthError && (
        <motion.div
          key="offline"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="relative z-10 overflow-hidden"
        >
          <div className="flex items-center justify-center gap-2.5 border-b border-amber-300/15 bg-amber-400/[0.07] px-4 py-1.5 text-[12px] text-amber-100/90">
            <PlugZap size={13} className="text-amber-300" />
            Memory API offline. Start the backend on <span className="font-mono">127.0.0.1:8787</span>; the UI reconnects automatically.
            <button onClick={refreshHealth} className="ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-amber-200 hover:bg-amber-400/10">
              <RotateCw size={11} /> Retry
            </button>
          </div>
        </motion.div>
      )}
      {!healthError && llmMissing && (
        <motion.div
          key="llm"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="relative z-10 overflow-hidden"
        >
          <div className="flex items-center justify-center gap-2.5 border-b border-violet-300/15 bg-[linear-gradient(90deg,rgba(124,92,255,0.10),rgba(34,211,238,0.06))] px-4 py-1.5 text-[12px] text-zinc-200">
            <KeyRound size={13} className="text-violet-300" />
            <span>
              <span className="font-semibold text-violet-200">Connect a model:</span> add <span className="rounded bg-black/40 px-1 font-mono text-[11px] text-zinc-100">NOVITA_API_KEY</span> to{' '}
              <span className="font-mono">.env</span> and restart the API. Code, sources and checkpoints still work.
            </span>
            <button aria-label="Dismiss" onClick={() => setLlmDismissed(true)} className="ml-1 rounded p-0.5 text-zinc-500 hover:text-zinc-200">
              <X size={12} />
            </button>
          </div>
        </motion.div>
      )}
      {mode === 'off' && (
        <motion.div
          key="off"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="relative z-10 overflow-hidden"
        >
          <div className="flex items-center justify-center gap-2 border-b border-white/[0.06] bg-zinc-500/[0.08] px-4 py-1.5 text-[12px] text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
            Memory disabled. Answers come from code only.
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function StatusFooter() {
  const { lastLatency, sessionId, health } = useApp();
  return (
    <footer className="relative z-10 flex h-7 shrink-0 items-center gap-4 border-t border-white/[0.05] bg-black/30 px-4 font-mono text-[10.5px] text-zinc-500">
      <span className="flex items-center gap-1.5">
        <Activity size={11} className="text-zinc-600" /> last recall <span className="text-zinc-300 tabular">{fmtMs(lastLatency)}</span>
      </span>
      <span>
        session <span className="text-zinc-300">{shortId(sessionId)}</span>
      </span>
      {health?.data_dir && (
        <span className="hidden md:inline">
          data <span className="text-zinc-400">{health.data_dir}</span>
        </span>
      )}
      {health?.model && (
        <span className="hidden lg:inline">
          model <span className="text-zinc-400">{health.model}</span>
        </span>
      )}
      <span className="ml-auto flex items-center gap-1.5 font-sans">
        <span className="mr-1 text-[10px] uppercase tracking-[0.12em] text-zinc-600">Powered by</span>
        {['Cognee', 'Entire', 'Entire Graph', 'Snyk', 'Novita AI'].map((n) => (
          <span key={n} className="rounded-[5px] border border-white/[0.08] px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.09em] text-zinc-400">
            {n}
          </span>
        ))}
      </span>
    </footer>
  );
}

function Workbench() {
  const { panelWide } = useApp();
  return (
    <div className="relative flex h-full flex-col">
      <div className="backdrop" aria-hidden />
      <TopBar />
      <Banners />
      <main className="scroll-thin relative z-10 min-h-0 flex-1 p-3 max-[1099px]:overflow-y-auto">
        <div
          className="grid h-full min-h-0 gap-3 max-[1099px]:h-auto max-[1099px]:grid-cols-1!"
          style={{
            gridTemplateColumns: panelWide ? '260px minmax(0,0.9fr) minmax(0,1.6fr)' : '260px minmax(0,1fr) 440px',
            transition: 'grid-template-columns 320ms cubic-bezier(0.2,0.8,0.2,1)',
          }}
        >
          <div className="min-h-0 max-[1099px]:h-[320px]">
            <LeftRail />
          </div>
          <div className="min-h-0 max-[1099px]:h-[70vh]">
            <CodeViewer />
          </div>
          <div className="min-h-0 max-[1099px]:h-[85vh]">
            <RightPanel />
          </div>
        </div>
      </main>
      <StatusFooter />
      <TraceDrawer />
      <ForgetDialog />
      <CommandPalette />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Workbench />
    </AppProvider>
  );
}
