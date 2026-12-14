import { type ReactNode } from 'react';
import { FOCUS_RING, HIT_AREA_SMALL } from './hitArea';

export interface ToolbarButtonProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly onClick: () => void;
  readonly testId: string;
  readonly title?: string;
  /** Tela do botão aberta (ex.: Quadro): fica marcado em violeta. */
  readonly active?: boolean;
  /** Extra no canto do botão (ex.: bolinha de novidade do navegador). */
  readonly badge?: ReactNode;
}

const IDLE = 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-zinc-100';
const ACTIVE = 'border-violet-300/40 bg-violet-400/15 text-violet-200 hover:bg-violet-400/25';

/** Botão da barra de abas com ícone + nome: o nome dá uma área de clique maior que só o ícone. */
export function ToolbarButton({ icon, label, onClick, testId, title, active, badge }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? label}
      aria-pressed={active}
      data-testid={testId}
      className={`${HIT_AREA_SMALL} ${FOCUS_RING} inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium ${active ? ACTIVE : IDLE}`}
    >
      {icon}
      <span>{label}</span>
      {badge}
    </button>
  );
}
