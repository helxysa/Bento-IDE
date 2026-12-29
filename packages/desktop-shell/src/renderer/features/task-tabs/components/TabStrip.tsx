import { type ReactNode, useEffect, useRef } from 'react';

/** Roda do mouse comum só anda na vertical; gesto já horizontal o navegador trata sozinho. */
export function wheelScroll(deltaX: number, deltaY: number): number {
  return Math.abs(deltaX) > Math.abs(deltaY) ? 0 : deltaY;
}

export interface TabStripProps {
  /** Muda quando a aba ativa, a lista ou um título muda: a faixa volta a mostrar a aba ativa. */
  readonly revealKey: string;
  /** Abas sendo criadas: quando aumenta, a faixa mostra o "Criando…" (resposta ao clique no "+"). */
  readonly creating: number;
  readonly children: ReactNode;
}

/**
 * Faixa rolável das abas, sem barra de rolagem (ela cobria as abas). A aba ativa fica sempre à
 * vista, também quando a faixa encolhe porque o lado direito da barra mudou de largura.
 */
export function TabStrip({ revealKey, creating, children }: TabStripProps) {
  const ref = useRef<HTMLDivElement>(null);
  const shownCreating = useRef(0);

  useEffect(() => {
    const strip = ref.current;
    if (!strip) {
      return undefined;
    }
    const target = creating > shownCreating.current ? '[data-testid="creating-tab"]' : '[aria-selected="true"]';
    shownCreating.current = creating;
    const reveal = () => strip.querySelector(target)?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [revealKey, creating]);

  return (
    <div
      ref={ref}
      data-testid="tab-strip"
      onWheel={(event) => {
        event.currentTarget.scrollLeft += wheelScroll(event.deltaX, event.deltaY);
      }}
      className="flex min-w-0 items-stretch overflow-x-auto [scrollbar-width:none]"
    >
      {children}
    </div>
  );
}
