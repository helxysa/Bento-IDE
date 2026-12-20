import { useEffect } from 'react';
import { FOCUS_RING, HIT_AREA_ICON } from '../../../shared/ui';

export interface ResourceConfirmation {
  /** Nome curto da ação no bloco violeta ("Apagar worktree"). */
  readonly title: string;
  /** O alvo, em mono (pasta ou volume). */
  readonly target: string;
  readonly description: string;
  /** Aviso que muda o que a pessoa faz (ex.: alterações não commitadas). */
  readonly warning: string | null;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
}

/** Confirmação de ação destrutiva no padrão "status line"; Esc e clique fora cancelam. */
export function ResourceConfirmModal({ confirmation, onCancel }: { readonly confirmation: ResourceConfirmation | null; readonly onCancel: () => void }) {
  useEffect(() => {
    if (!confirmation) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [confirmation, onCancel]);

  if (!confirmation) {
    return null;
  }
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={confirmation.title}
      data-testid="resources-confirm"
      onClick={(event) => {
        event.stopPropagation();
        onCancel();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
    >
      <div onClick={(event) => event.stopPropagation()} className="w-full max-w-md overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] text-[11px] shadow-2xl">
        <header className="flex h-7 items-center gap-1 border-b border-white/[0.08] bg-[#1b1d23] px-1">
          <span className="flex h-5 shrink-0 items-center rounded-md bg-violet-300 px-2 font-medium text-zinc-900">{confirmation.title}</span>
          <span className="min-w-0 flex-1 truncate px-2 font-mono text-[10.5px] text-zinc-300">{confirmation.target}</span>
          <button type="button" aria-label="Cancelar" onClick={onCancel} className={`h-5 w-5 shrink-0 cursor-pointer rounded-md text-zinc-500 hover:text-zinc-100 ${FOCUS_RING}`}>
            ✕
          </button>
        </header>
        <div className="space-y-2 p-3">
          <p className="text-zinc-400">{confirmation.description}</p>
          {confirmation.warning ? <p className="text-rose-300">{confirmation.warning}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className={`h-6 cursor-pointer rounded-md border border-white/[0.08] bg-white/[0.04] px-2 text-zinc-300 hover:bg-white/[0.09] ${HIT_AREA_ICON} ${FOCUS_RING}`}
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="resources-confirm-submit"
              onClick={confirmation.onConfirm}
              className={`h-6 cursor-pointer rounded-md border border-rose-300/30 bg-rose-300/10 px-2 text-rose-300 hover:bg-rose-300/20 ${HIT_AREA_ICON} ${FOCUS_RING}`}
            >
              {confirmation.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
