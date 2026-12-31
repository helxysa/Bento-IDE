import { useEffect } from 'react';

export interface RequestedBoardOptions {
  /** Workspace cujo Quadro foi pedido de fora (a lateral em outro workspace). */
  readonly requested: string | null | undefined;
  readonly workspaceId: string;
  /** Há uma aba deste projeto ativa: antes disso o Quadro seria fechado pela troca de aba. */
  readonly ready: boolean;
  readonly show: () => void;
  readonly onShown: (() => void) | undefined;
}

/** Abre o Quadro depois de entrar no workspace pedido. */
export function useRequestedBoard({ requested, workspaceId, ready, show, onShown }: RequestedBoardOptions): void {
  useEffect(() => {
    if (requested === workspaceId && ready) {
      show();
      onShown?.();
    }
  }, [requested, workspaceId, ready, show, onShown]);
}
