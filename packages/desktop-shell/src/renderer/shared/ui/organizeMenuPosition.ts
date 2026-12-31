/** Tamanho do menu "Ordem e cor" (`w-44` e a altura do conteúdo fixo). */
const MENU = { width: 176, height: 136 } as const;
const MARGIN = 8;
const GAP = 4;

/** Abaixo do botão, alinhado pela direita; sem caber, alinha pela esquerda ou sobe. */
export function organizeMenuPosition(anchor: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>, viewport: { readonly width: number; readonly height: number }) {
  const fromRight = anchor.right - MENU.width;
  const left = Math.min(fromRight < MARGIN ? anchor.left : fromRight, viewport.width - MARGIN - MENU.width);
  const below = anchor.bottom + GAP;
  const top = below + MENU.height > viewport.height - MARGIN ? anchor.top - GAP - MENU.height : below;
  return { left: Math.max(MARGIN, left), top: Math.max(MARGIN, top) };
}
