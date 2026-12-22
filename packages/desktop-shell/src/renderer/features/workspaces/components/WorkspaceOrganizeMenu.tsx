import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, SlidersHorizontal } from 'lucide-react';
import { type WorkspaceColor } from '@bento/core-domain';
import { WORKSPACE_COLOR_CHOICES, WORKSPACE_COLOR_TONES } from '../../../shared/ui';

export interface WorkspaceOrganizeMenuProps {
  readonly workspaceName: string;
  readonly color: WorkspaceColor | null;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly onMove: (delta: -1 | 1) => void;
  readonly onColor: (color: WorkspaceColor | null) => void;
}

const ITEM = 'flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-zinc-300 hover:bg-white/[0.06] disabled:cursor-default disabled:opacity-40';

function useCloseOnOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    const onDown = (event: MouseEvent) => ref.current && !ref.current.contains(event.target as Node) && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open, close]);
  return ref;
}

/** Organizar um workspace: mover na ordem (também pelo teclado) e escolher a linha de cor. */
export function WorkspaceOrganizeMenu({ workspaceName, color, canMoveUp, canMoveDown, onMove, onColor }: WorkspaceOrganizeMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useCloseOnOutside(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Organizar ${workspaceName}`}
        title="Ordem e cor"
        data-testid={`organize-workspace-${workspaceName}`}
        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100"
      >
        <SlidersHorizontal size={12} strokeWidth={1.6} />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-7 z-20 w-44 rounded-md border border-white/[0.14] bg-[#181a1f] p-1 shadow-lg">
          <button type="button" role="menuitem" disabled={!canMoveUp} onClick={() => onMove(-1)} className={ITEM}>
            <ArrowUp size={12} strokeWidth={1.6} /> Mover para cima
          </button>
          <button type="button" role="menuitem" disabled={!canMoveDown} onClick={() => onMove(1)} className={ITEM}>
            <ArrowDown size={12} strokeWidth={1.6} /> Mover para baixo
          </button>
          <div className="my-1 border-t border-white/[0.08]" />
          <div className="grid grid-cols-5 gap-1 px-1 py-1" data-testid={`color-choices-${workspaceName}`}>
            <button type="button" title="Sem cor" aria-label="Sem cor" onClick={() => onColor(null)} className="flex h-5 w-5 cursor-pointer items-center justify-center rounded border border-white/[0.14] text-zinc-500 hover:border-white/[0.3]">
              {color === null ? <Check size={10} strokeWidth={2} /> : null}
            </button>
            {WORKSPACE_COLOR_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                title={WORKSPACE_COLOR_TONES[choice].label}
                aria-label={WORKSPACE_COLOR_TONES[choice].label}
                data-testid={`color-${choice}`}
                onClick={() => onColor(choice)}
                className={`flex h-5 w-5 cursor-pointer items-center justify-center rounded ${WORKSPACE_COLOR_TONES[choice].line} hover:opacity-80`}
              >
                {color === choice ? <Check size={10} strokeWidth={2} className="text-[#181a1f]" /> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
