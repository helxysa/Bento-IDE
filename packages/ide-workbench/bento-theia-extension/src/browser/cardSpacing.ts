/** Folga entre as áreas (e o respiro em volta delas, no `bento-cards.css`). */
export const CARD_GAP_PX = 8;

/** Só os splits que separam as áreas: lateral | (editor / painel de baixo) | CLI. */
export function applyCardSpacing(layouts: ReadonlyArray<{ spacing: number }>, gap: number): void {
  for (const layout of layouts) {
    layout.spacing = gap;
  }
}
