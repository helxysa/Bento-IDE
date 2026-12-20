import { type LucideIcon } from 'lucide-react';
import { FOCUS_RING, HIT_AREA_ICON } from '../../../shared/ui';

/** Botão só com ícone do system design (`h-6 w-6`, área de 32 px, foco violeta, hover sem animação). */
export function ResourceIconButton({
  icon: Icon,
  label,
  disabled = false,
  onClick
}: {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-white/[0.04] disabled:hover:text-zinc-400 ${HIT_AREA_ICON} ${FOCUS_RING}`}
    >
      <Icon size={12} strokeWidth={1.6} />
    </button>
  );
}
