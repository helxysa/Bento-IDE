import { type MouseEvent, useCallback, useState } from 'react';

/** Onde o menu da aba está aberto; `onContextMenu` também vem do Shift+F10. */
export function useTabMenu() {
  const [position, setPosition] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const open = useCallback((event: MouseEvent) => {
    event.preventDefault();
    setPosition({ x: event.clientX, y: event.clientY });
  }, []);
  const close = useCallback(() => setPosition(null), []);
  return { position, open, close };
}
