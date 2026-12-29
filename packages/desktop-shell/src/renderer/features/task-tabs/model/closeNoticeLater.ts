/** Tempo para ler uma frase curta e voltar ao que se fazia; o ✕ fecha antes. */
export const NOTICE_MS = 8000;

/** Fecha o aviso sozinho depois de `NOTICE_MS`. Devolve o cancelamento. */
export function closeNoticeLater(notice: string | null, close: () => void): (() => void) | undefined {
  if (notice === null) {
    return undefined;
  }
  const timer = setTimeout(close, NOTICE_MS);
  return () => clearTimeout(timer);
}
