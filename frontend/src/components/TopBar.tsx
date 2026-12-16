import { motion } from 'motion/react';
import { Command, Moon, Plus, Sun } from 'lucide-react';
import { FIXTURE_MODE } from '../api';
import { fmtInt, shortId } from '../lib/format';
import { useApp } from '../state';
import type { RepoId } from '../types';
import { MODE_OPTIONS } from './WhyPanel';
import { Dot, Kbd, Segmented, cx } from './ui';

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative h-7 w-7">
        <div className="absolute inset-0 rounded-lg bg-[var(--accent)] opacity-30 blur-md" />
        <svg viewBox="0 0 32 32" className="relative h-7 w-7" aria-hidden>
          <defs>
            <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#7c5cff" />
              <stop offset="1" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="8" fill="var(--surface-raised)" stroke="var(--hairline)" />
          <g stroke="url(#lg)" strokeWidth="1.8" strokeLinecap="round">
            <line x1="9" y1="10" x2="16" y2="21" />
            <line x1="23" y1="9" x2="16" y2="21" />
            <line x1="9" y1="10" x2="23" y2="9" />
          </g>
          <circle cx="9" cy="10" r="2.8" fill="#a78bfa" />
          <circle cx="23" cy="9" r="2.8" fill="#22d3ee" />
          <circle cx="16" cy="21" r="3.3" fill="#fff" />
        </svg>
      </div>
      <div className="text-[15.5px] font-semibold tracking-[-0.02em] text-zinc-100">
        <span className="text-gradient">Why</span>Graph
      </div>
    </div>
  );
}

function StatPill({ dot, children, title, wide }: { dot?: string; children: React.ReactNode; title?: string; wide?: boolean }) {
  return (
    <div
      title={title}
      className={cx('hidden h-7 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11.5px] text-zinc-400', wide ? '2xl:flex' : 'lg:flex')}
    >
      {dot && <Dot color={dot} />}
      {children}
    </div>
  );
}

export function SponsorChip({ name, title }: { name: string; title?: string }) {
  return (
    <span
      title={title ?? name}
      className="inline-flex h-6 items-center whitespace-nowrap rounded-md border border-white/[0.08] bg-white/[0.025] px-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-zinc-400"
    >
      {name}
    </span>
  );
}

const REPOS: { id: RepoId; label: string; sub?: string }[] = [
  { id: 'acme-pay', label: 'acme-pay' },
  { id: 'whygraph', label: 'whygraph', sub: 'this app' },
];

export default function TopBar() {
  const { health, healthError, healthLoading, mode, setMode, newSession, sessionId, repo, setRepo, setPaletteOpen, theme, toggleTheme } = useApp();
  const status = healthError ? '#fb7185' : !health ? '#71717a' : health.ok && health.seeded !== false ? '#34d399' : '#fbbf24';
  const statusText = healthError ? 'API offline' : healthLoading && !health ? 'connecting…' : health?.seeded === false ? 'not seeded' : 'live';

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.06] bg-[var(--topbar)] px-4 backdrop-blur-xl">
      <Logo />
      <div className="mx-1 h-5 w-px bg-white/10" />
      <nav aria-label="Repository" className="flex items-center gap-0.5 rounded-lg border border-white/[0.07] bg-black/25 p-0.5">
        {REPOS.map((r) => (
          <button
            key={r.id}
            onClick={() => setRepo(r.id)}
            className={cx(
              'relative h-7 whitespace-nowrap rounded-md px-2.5 font-mono text-[12px] transition-colors',
              repo === r.id ? 'text-zinc-100' : 'text-zinc-500 hover:text-zinc-200',
            )}
          >
            {repo === r.id && (
              <motion.span layoutId="repo-tab" className="absolute inset-0 -z-10 rounded-md bg-white/[0.08] ring-1 ring-white/[0.1]" />
            )}
            {r.label}
            {r.sub && <span className="ml-1 hidden font-sans text-[10.5px] text-zinc-500 2xl:inline">({r.sub})</span>}
          </button>
        ))}
      </nav>

      <div className="ml-2 flex items-center gap-1.5">
        <StatPill dot={status} title={healthError ?? undefined}>
          <span className="text-zinc-300">Cognee</span>
          {health?.memory ? (
            <span className="font-mono tabular text-zinc-400">
              {fmtInt(health.memory.nodes)} nodes · {fmtInt(health.memory.edges)} edges
            </span>
          ) : (
            <span className="text-zinc-500">{statusText}</span>
          )}
        </StatPill>
        {health?.provider?.llm && (
          <StatPill wide>
            <span className="text-zinc-500">LLM</span>
            <span className="max-w-[140px] truncate font-mono text-zinc-300">{health.provider.llm}</span>
          </StatPill>
        )}
        {health?.checkpoints !== undefined && (
          <StatPill dot="#fbbf24">
            <span className="text-zinc-300">Entire</span>
            <span className="font-mono tabular">{fmtInt(health.checkpoints)} checkpoints</span>
          </StatPill>
        )}
        <div className="hidden items-center gap-1 xl:flex" aria-label="Built with">
          {['Entire Graph', 'Snyk', 'Novita AI'].map((n) => (
            <SponsorChip key={n} name={n} />
          ))}
        </div>
        {FIXTURE_MODE && (
          <span className="rounded-md border border-amber-300/40 bg-amber-400/15 px-2 py-1 font-mono text-[10.5px] font-bold tracking-wider text-amber-200">
            FIXTURE DATA
          </span>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2">
        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-500 2xl:inline">Memory</span>
          <Segmented ariaLabel="Recall mode" value={mode} options={MODE_OPTIONS} onChange={setMode} />
        </div>
        <div className="mx-1 h-5 w-px bg-white/10" />
        <button
          onClick={() => void newSession()}
          className="group flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-white/[0.08] bg-white/[0.04] pl-2 pr-2.5 text-[12px] text-zinc-300 transition-colors hover:border-white/[0.15] hover:bg-white/[0.08]"
          title="New session: clears short-term context, long-term memory persists"
        >
          <Plus size={13} className="text-zinc-400 transition-transform group-hover:rotate-90" />
          <span className="hidden 2xl:inline">New session</span>
          <span className="rounded bg-black/40 px-1.5 py-px font-mono text-[10.5px] text-zinc-500">{shortId(sessionId)}</span>
        </button>
        <button
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition-colors hover:text-zinc-100"
        >
          <motion.span key={theme} initial={{ rotate: -90, opacity: 0, scale: 0.6 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
            {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
          </motion.span>
        </button>
        <button
          onClick={() => setPaletteOpen(true)}
          aria-label="Open command palette"
          className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 text-zinc-400 hover:text-zinc-100"
        >
          <Command size={13} />
          <Kbd>K</Kbd>
        </button>
      </div>
    </header>
  );
}
