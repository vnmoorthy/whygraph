import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, KeyRound, PlugZap, RotateCw } from 'lucide-react';
import { motion } from 'motion/react';
import { kindColor, kindFromRef, withAlpha } from '../lib/colors';
import type { NodeType, Provenance } from '../types';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

type BtnVariant = 'primary' | 'ghost' | 'subtle' | 'danger';
export function Button({
  variant = 'subtle',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' }) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-all duration-150 select-none disabled:opacity-40 disabled:pointer-events-none active:scale-[0.98] whitespace-nowrap';
  const sizes = size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-8.5 px-3 text-[13px]';
  const variants: Record<BtnVariant, string> = {
    primary:
      'text-[#fff] bg-[linear-gradient(135deg,var(--accent),color-mix(in_oklab,var(--accent)_55%,var(--accent-2)))] shadow-[0_0_0_1px_rgba(255,255,255,0.12)_inset,0_8px_24px_-8px_var(--accent)] hover:brightness-110',
    ghost: 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]',
    subtle: 'text-zinc-200 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.09] hover:border-white/[0.14]',
    danger: 'text-rose-100 bg-rose-500/15 border border-rose-400/25 hover:bg-rose-500/25',
  };
  return (
    <button className={cx(base, sizes, variants[variant], className)} {...rest}>
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.07] hover:text-zinc-100 disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function RefChip({
  refId,
  kind,
  onClick,
  active,
  size = 'sm',
}: {
  refId: string;
  kind?: NodeType;
  onClick?: (e: React.MouseEvent) => void;
  active?: boolean;
  size?: 'xs' | 'sm';
}) {
  const color = kindColor(kind ?? kindFromRef(refId));
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      onClick={onClick}
      className={cx(
        'inline-flex items-center gap-1 rounded-md border font-mono align-baseline transition-all',
        size === 'xs' ? 'px-1 py-px text-[10px]' : 'px-1.5 py-[1px] text-[11px]',
        onClick && 'cursor-pointer hover:brightness-125',
      )}
      style={{
        color,
        background: withAlpha(color, active ? 0.22 : 0.1),
        borderColor: withAlpha(color, active ? 0.6 : 0.25),
        boxShadow: active ? `0 0 14px ${withAlpha(color, 0.35)}` : undefined,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {refId}
    </Tag>
  );
}

export function ProvenanceBadge({ provenance }: { provenance?: Provenance }) {
  if (!provenance) return null;
  if (provenance === 'real')
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/30 bg-amber-400/10 px-1.5 py-px font-mono text-[10px] font-semibold tracking-wide text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_#fbbf24]" />
        REAL · Entire
      </span>
    );
  return (
    <span className="inline-flex items-center rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-px font-mono text-[10px] font-semibold tracking-wide text-zinc-400">
      SAMPLE
    </span>
  );
}

export function Spinner({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cx('inline-block animate-spin rounded-full border-2 border-white/15 border-t-[var(--accent)]', className)}
      style={{ width: size, height: size }}
    />
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-white/12 bg-white/[0.06] px-1 font-mono text-[10px] text-zinc-400 shadow-[inset_0_-1px_0_rgba(255,255,255,0.06)]">
      {children}
    </kbd>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-500">{children}</div>
      {right}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  tone = 'accent',
  compact,
}: {
  icon: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  tone?: 'accent' | 'amber' | 'emerald';
  compact?: boolean;
}) {
  const ring =
    tone === 'amber'
      ? 'from-amber-400/30 to-amber-400/0 text-amber-300'
      : tone === 'emerald'
        ? 'from-emerald-400/30 to-emerald-400/0 text-emerald-300'
        : 'from-[var(--accent)]/40 to-transparent text-[var(--accent)]';
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className={cx('flex flex-col items-center text-center', compact ? 'px-4 py-6' : 'px-6 py-12')}
    >
      <div className={cx('relative mb-4 rounded-2xl bg-gradient-to-b p-px', ring)}>
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-raised)]">{icon}</div>
        <div className="absolute inset-0 -z-10 rounded-2xl bg-current opacity-20 blur-xl" />
      </div>
      <div className="text-[14px] font-semibold tracking-tight text-zinc-100">{title}</div>
      {body && <div className="mt-1.5 max-w-[320px] text-[12.5px] leading-relaxed text-zinc-500">{body}</div>}
      {action && <div className="mt-4">{action}</div>}
    </motion.div>
  );
}

export function ErrorState({ message, onRetry, compact }: { message: string; onRetry?: () => void; compact?: boolean }) {
  const offline = /reach the WhyGraph API|unreachable/i.test(message);
  const noModel = !offline && /LLM provider|NOVITA_API_KEY|OPENAI_API_KEY|not configured/i.test(message);
  if (noModel)
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className={cx('relative overflow-hidden rounded-xl border border-violet-300/20 bg-[linear-gradient(135deg,rgba(124,92,255,0.10),rgba(34,211,238,0.05))]', compact ? 'p-3' : 'p-4')}
        role="status"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-400/15 text-violet-300">
            <KeyRound size={15} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-violet-100">Connect a model to answer</div>
            <div className="mt-0.5 break-words text-[12px] leading-relaxed text-zinc-400">
              Memory is ready, but no LLM is configured. Add <span className="rounded bg-black/40 px-1 font-mono text-[11px] text-zinc-200">NOVITA_API_KEY</span> to{' '}
              <span className="font-mono">.env</span> and restart the API.
            </div>
          </div>
          {onRetry && (
            <Button size="sm" variant="subtle" onClick={onRetry}>
              <RotateCw size={12} /> Retry
            </Button>
          )}
        </div>
      </motion.div>
    );
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={cx(
        'relative overflow-hidden rounded-xl border',
        offline ? 'border-amber-300/20 bg-amber-400/[0.05]' : 'border-rose-400/20 bg-rose-500/[0.06]',
        compact ? 'p-3' : 'p-4',
      )}
      role="alert"
    >
      <div className="flex items-start gap-3">
        <div
          className={cx(
            'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
            offline ? 'bg-amber-400/15 text-amber-300' : 'bg-rose-500/15 text-rose-300',
          )}
        >
          {offline ? <PlugZap size={15} /> : <AlertTriangle size={15} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className={cx('text-[13px] font-semibold', offline ? 'text-amber-200' : 'text-rose-200')}>
            {offline ? 'Memory API offline' : 'Request failed'}
          </div>
          <div className="mt-0.5 break-words text-[12px] leading-relaxed text-zinc-400">{message}</div>
        </div>
        {onRetry && (
          <Button size="sm" variant="subtle" onClick={onRetry}>
            <RotateCw size={12} /> Retry
          </Button>
        )}
      </div>
    </motion.div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: ReactNode; color?: string; title?: string }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="relative inline-flex items-center rounded-lg border border-white/[0.08] bg-black/30 p-0.5"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative z-10 inline-flex items-center gap-1.5 rounded-md font-medium transition-colors',
              size === 'sm' ? 'h-6 px-2 text-[11.5px]' : 'h-7 px-2.5 text-[12.5px]',
              active ? 'text-zinc-100' : 'text-zinc-500 hover:text-zinc-200',
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${ariaLabel}`}
                className="absolute inset-0 -z-10 rounded-md"
                style={{
                  background: o.color ? withAlpha(o.color, 0.18) : 'var(--seg-bg)',
                  boxShadow: o.color
                    ? `inset 0 0 0 1px ${withAlpha(o.color, 0.45)}, 0 0 18px -4px ${withAlpha(o.color, 0.6)}`
                    : 'inset 0 0 0 1px var(--seg-ring)',
                }}
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Seconds elapsed since `startedAt` (performance.now()), ticking while `running`. */
export function useElapsed(startedAt: number | undefined, running: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(t);
  }, [running]);
  if (!startedAt) return 0;
  return Math.max(0, (now - startedAt) / 1000);
}

export function Dot({ color, pulse }: { color: string; pulse?: boolean }) {
  return (
    <span className="relative inline-flex h-2 w-2">
      {pulse && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: color }} />}
      <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
    </span>
  );
}
