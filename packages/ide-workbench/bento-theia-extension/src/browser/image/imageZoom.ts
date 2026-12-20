/** Zoom do visualizador de imagem: "ajustar à tela", tamanho real e passos de zoom. */

export const ZOOM_STEPS: ReadonlyArray<number> = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8];

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Cabe inteira na área visível; imagem menor que a área fica no tamanho real (não estica). */
export function fitScale(image: Size, area: Size): number {
  if (image.width <= 0 || image.height <= 0 || area.width <= 0 || area.height <= 0) {
    return 1;
  }
  return Math.min(1, area.width / image.width, area.height / image.height);
}

/** Próximo passo acima ou abaixo da escala atual (a escala do "ajustar" pode cair entre passos). */
export function stepZoom(current: number, direction: 1 | -1): number {
  const first = ZOOM_STEPS[0] ?? current;
  const last = ZOOM_STEPS[ZOOM_STEPS.length - 1] ?? current;
  if (direction > 0) {
    return ZOOM_STEPS.find((step) => step > current + 1e-6) ?? last;
  }
  return [...ZOOM_STEPS].reverse().find((step) => step < current - 1e-6) ?? first;
}

export function zoomLabel(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}
