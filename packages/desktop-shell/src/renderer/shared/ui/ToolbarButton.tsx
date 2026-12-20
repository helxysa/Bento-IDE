import { type ReactNode } from 'react';
import { BAR_SEGMENT, BAR_SEGMENT_TONES, type BarSegmentTone } from './barSegment';
import { FOCUS_RING } from './hitArea';

export interface ToolbarButtonProps {
  readonly icon: ReactNode;
  /** Nome ao lado do ícone; sem ele, botão só de ícone (o `title` vira o nome acessível). */
  readonly label?: string;
  readonly onClick: () => void;
  readonly testId: string;
  readonly title?: string;
  /** Tela do botão aberta (ex.: Quadro): fica marcado em violeta. */
  readonly active?: boolean;
  /** Cor de estado que vence `active` (ex.: CLI ligado em verde, erro em vermelho). */
  readonly tone?: BarSegmentTone;
  /** Extra no canto do botão (ex.: bolinha de novidade do navegador). */
  readonly badge?: ReactNode;
}

/** Botão da barra de abas: segmento da altura toda da barra, como as abas, com ícone + nome. */
export function ToolbarButton({ icon, label, onClick, testId, title, active, tone, badge }: ToolbarButtonProps) {
  const resolvedTone = tone ?? (active ? 'active' : 'idle');
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? label}
      aria-label={label ? undefined : title}
      aria-pressed={active}
      data-testid={testId}
      className={`${BAR_SEGMENT} ${BAR_SEGMENT_TONES[resolvedTone]} ${FOCUS_RING}`}
    >
      {icon}
      {label ? <span className="max-w-[180px] truncate">{label}</span> : null}
      {badge}
    </button>
  );
}
