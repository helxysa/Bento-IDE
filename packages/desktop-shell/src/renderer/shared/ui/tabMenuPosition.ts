const MARGIN = 8;

/** Menu no ponto do clique, sem sair da janela; o que não couber rola. */
export function tabMenuPosition(point: { readonly x: number; readonly y: number }, viewport: { readonly width: number; readonly height: number }, width: number) {
  const left = Math.max(MARGIN, Math.min(point.x, viewport.width - width - MARGIN));
  const top = Math.max(MARGIN, Math.min(point.y, viewport.height - 240));
  return { left, top, width, maxHeight: viewport.height - top - MARGIN };
}
