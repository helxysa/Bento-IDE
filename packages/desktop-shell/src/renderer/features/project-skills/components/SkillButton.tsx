import { type ReactNode } from 'react';
import { FOCUS_RING, HIT_AREA_SMALL } from '../../../shared/ui';

const TONES = {
  primary: 'border-violet-300/30 bg-violet-300/10 text-violet-200 hover:bg-violet-300/20',
  neutral: 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09]',
  quiet: 'border-transparent bg-transparent text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-100'
} as const;

/** Botão de texto pequeno do system design (h-6, área de 32 px, foco violeta, hover sem animação). */
export function SkillButton({
  tone = 'neutral',
  disabled = false,
  testId,
  onClick,
  children
}: {
  readonly tone?: keyof typeof TONES;
  readonly disabled?: boolean;
  readonly testId: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`h-6 shrink-0 cursor-pointer rounded-md border px-2 text-[11px] disabled:cursor-default disabled:opacity-40 ${TONES[tone]} ${HIT_AREA_SMALL} ${FOCUS_RING}`}
    >
      {children}
    </button>
  );
}
