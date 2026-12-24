import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  /** Highlights a switch that is on. Leave out for plain actions. */
  active?: boolean;
  tone?: 'amber' | 'ember';
  children: ReactNode;
}

export function IconButton({ label, active, tone = 'amber', className = '', children, ...rest }: IconButtonProps) {
  const color = active ? (tone === 'ember' ? 'text-ember' : 'text-amber') : 'text-muted hover:text-ink';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`inline-flex size-8 shrink-0 pointer-coarse:size-11 items-center justify-center rounded-md transition-colors hover:bg-raised disabled:pointer-events-none disabled:opacity-35 ${color} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/** A tag that can be switched on and off. */
export function Chip({ on, disabled, mono, onClick, children }: { on: boolean; disabled?: boolean; mono?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-full border px-2.5 py-1 text-xs pointer-coarse:px-3.5 pointer-coarse:py-2.5 whitespace-nowrap transition-colors disabled:cursor-default disabled:opacity-35 ${mono ? 'font-mono' : ''} ${
        on ? 'border-amber bg-amber font-medium text-vinyl' : 'border-edge text-muted enabled:hover:border-zinc-500 enabled:hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
