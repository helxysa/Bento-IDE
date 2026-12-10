/** Diferença que não vale um resize (arredondamento do Lumino). */
export const PANEL_WIDTH_TOLERANCE_PX = 2;

export interface ClaudePanelWidthInput {
  /** Largura real do painel se ele já está à vista com o CLI; null se não está. */
  readonly currentWidth: number | null;
  /** Largura pedida pelo Bento: a última real do projeto (ou o padrão no primeiro uso). */
  readonly requested: number;
}

/**
 * Largura a aplicar ao mostrar o painel do Claude, ou null para não mexer. A fonte única é a
 * largura que o Bento manda (a última medida no projeto); se a tela já está nela, nada muda.
 */
export function resolveClaudePanelWidth(input: ClaudePanelWidthInput): number | null {
  if (input.currentWidth !== null && Math.abs(input.currentWidth - input.requested) <= PANEL_WIDTH_TOLERANCE_PX) {
    return null;
  }
  return input.requested;
}

/** Medida que vale avisar ao Bento: painel aberto com o CLI, largura positiva e diferente da última. */
export function widthWorthReporting(measured: number | undefined, lastReported: number | null): number | null {
  if (measured === undefined || measured <= 0) {
    return null;
  }
  const rounded = Math.round(measured);
  if (lastReported !== null && Math.abs(rounded - lastReported) <= PANEL_WIDTH_TOLERANCE_PX) {
    return null;
  }
  return rounded;
}
