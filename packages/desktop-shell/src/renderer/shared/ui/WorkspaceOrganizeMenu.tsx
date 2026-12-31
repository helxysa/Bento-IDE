import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, SlidersHorizontal } from 'lucide-react';
import { type WorkspaceColor } from '@bento/core-domain';
import { organizeMenuPosition } from './organizeMenuPosition';
import { useCloseOnOutside } from './useCloseOnOutside';
import { useCoverView } from './viewCover';
import { WORKSPACE_COLOR_CHOICES, WORKSPACE_COLOR_TONES } from './WorkspaceColorEdge';

export interface WorkspaceOrganizeMenuProps {
  readonly workspaceName: string;
  readonly color: WorkspaceColor | null;
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly onMove: (delta: -1 | 1) => void;
  readonly onColor: (color: WorkspaceColor | null) => void;
  /** Test id do botão, quando o workspace aparece duas vezes na tela. */
  readonly testId?: string;
  /** Tamanho do botão na linha onde está. */
  readonly buttonSize?: string;
  /** Fecha o menu depois de mover ou colorir (lateral). */
  readonly closeOnChoose?: boolean;
}

const ITEM = 'flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-zinc-300 hover:bg-white/[0.06] disabled:cursor-default disabled:opacity-40';

/** A cópia da lateral troca o test id; o nome padrão continua escrito no botão (R93). */
const overrideTestId = (testId: string | undefined): object => (testId ? { 'data-testid': testId } : {});

/** Menu preso à janela: posição calculada do botão; rolar ou redimensionar fecha. */
function useOrganizeMenu() {
  const [at, setAt] = useState<{ readonly left: number; readonly top: number } | null>(null);
  const open = at !== null;
  const ref = useCloseOnOutside(open, () => setAt(null));
  useCoverView(open);
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const close = () => setAt(null);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);
  const toggle = (anchor: DOMRect) => setAt(open ? null : organizeMenuPosition(anchor, { width: window.innerWidth, height: window.innerHeight }));
  return { open, at: at ?? undefined, ref, toggle, close: () => setAt(null) };
}

/** Organizar um workspace: mover na ordem (também pelo teclado) e escolher a linha de cor. */
export function WorkspaceOrganizeMenu({ workspaceName, color, canMoveUp, canMoveDown, onMove, onColor, testId, buttonSize = 'h-6 w-6', closeOnChoose }: WorkspaceOrganizeMenuProps) {
  const { open, at, ref, toggle, close } = useOrganizeMenu();
  const move = (delta: -1 | 1) => {
    onMove(delta);
    if (closeOnChoose) {
      close();
    }
  };
  const paint = (value: WorkspaceColor | null) => {
    onColor(value);
    if (closeOnChoose) {
      close();
    }
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={(event) => toggle(event.currentTarget.getBoundingClientRect())}
        aria-label={`Organizar ${workspaceName}`}
        title="Ordem e cor"
        data-testid={`organize-workspace-${workspaceName}`}
        {...overrideTestId(testId)}
        className={`inline-flex ${buttonSize} cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100`}
      >
        <SlidersHorizontal size={12} strokeWidth={1.6} />
      </button>
      {open ? (
        <div role="menu" style={at} className="fixed z-[1000] w-44 rounded-md border border-white/[0.14] bg-cartao p-1 shadow-lg">
          <button type="button" role="menuitem" disabled={!canMoveUp} onClick={() => move(-1)} className={ITEM}>
            <ArrowUp size={12} strokeWidth={1.6} /> Mover para cima
          </button>
          <button type="button" role="menuitem" disabled={!canMoveDown} onClick={() => move(1)} className={ITEM}>
            <ArrowDown size={12} strokeWidth={1.6} /> Mover para baixo
          </button>
          <div className="my-1 border-t border-white/[0.08]" />
          <div className="grid grid-cols-5 gap-1 px-1 py-1" data-testid={`color-choices-${workspaceName}`}>
            <button type="button" title="Sem cor" aria-label="Sem cor" onClick={() => paint(null)} className="flex h-5 w-5 cursor-pointer items-center justify-center rounded border border-white/[0.14] text-zinc-500 hover:border-white/[0.3]">
              {color === null ? <Check size={10} strokeWidth={2} /> : null}
            </button>
            {WORKSPACE_COLOR_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                title={WORKSPACE_COLOR_TONES[choice].label}
                aria-label={WORKSPACE_COLOR_TONES[choice].label}
                data-testid={`color-${choice}`}
                onClick={() => paint(choice)}
                className={`flex h-5 w-5 cursor-pointer items-center justify-center rounded ${WORKSPACE_COLOR_TONES[choice].line} hover:opacity-80`}
              >
                {color === choice ? <Check size={10} strokeWidth={2} className="text-fundo" /> : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
