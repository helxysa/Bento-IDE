import { type ButtonHTMLAttributes, type ReactNode } from 'react';

export type PillButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: PillButtonVariant;
  readonly children: ReactNode;
}

const VARIANT_CLASSES: Record<PillButtonVariant, string> = {
  primary:
    'bg-zinc-100 text-zinc-950 hover:bg-white border border-transparent',
  secondary:
    'bg-white/[0.05] text-zinc-200 hover:bg-white/[0.09] border border-white/[0.09]',
  danger:
    'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-400/25',
  ghost:
    'bg-transparent text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 border border-transparent'
};

export function PillButton({
  variant = 'primary',
  className = '',
  type = 'button',
  children,
  ...rest
}: PillButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
