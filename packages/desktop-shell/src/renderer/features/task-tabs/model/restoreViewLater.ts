/** Espera curta: um menu que abre logo depois do outro não faz a view piscar no meio. */
const RESTORE_DELAY_MS = 120;

export interface ViewRestoreTarget {
  readonly activeTabId: string | null;
  readonly modalOpen: boolean;
  /** Aba nova ainda abrindo: trazer a antiga agora correria com ela e poderia ficar por cima. */
  readonly opening: boolean;
}

/**
 * Traz a view do Theia de volta depois que um menu fecha. `read` roda só na hora de voltar: o item
 * clicado pode ter aberto uma aba nova nesse meio-tempo; se ela ainda abre, espera. Devolve o cancelamento.
 */
export function restoreViewLater(read: () => ViewRestoreTarget, restore: (activeTabId: string | null) => void): () => void {
  const timer = setInterval(() => {
    const { activeTabId, modalOpen, opening } = read();
    if (opening) {
      return;
    }
    clearInterval(timer);
    if (!modalOpen) {
      restore(activeTabId);
    }
  }, RESTORE_DELAY_MS);
  return () => clearInterval(timer);
}
