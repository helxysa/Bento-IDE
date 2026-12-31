import { type MouseEvent as ReactMouseEvent, useCallback } from 'react';

/** Arrasto da borda esquerda de um painel: a largura é a distância até a borda direita dele. */
export function useResizeFromRight(limits: { readonly min: number; readonly max: number }, onResize: (widthPx: number) => void) {
  const { min, max } = limits;
  return useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      event.preventDefault();
      const right = event.currentTarget.parentElement?.getBoundingClientRect().right ?? window.innerWidth;
      const move = (moveEvent: MouseEvent) => {
        const limit = Math.min(max, Math.round(window.innerWidth * 0.6));
        onResize(Math.max(min, Math.min(limit, Math.round(right - moveEvent.clientX))));
      };
      const stop = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', stop);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', stop);
    },
    [min, max, onResize]
  );
}
