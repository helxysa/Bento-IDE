import { useRef } from 'react';
import { useViewSnapshot } from '../hooks/useIdeViewCover';

export interface ViewBackdropProps {
  /** O Quadro ocupa o lugar da view: sem foto atrás dele. */
  readonly hidden: boolean;
  readonly tabId: string | null;
}

export function ViewBackdrop({ hidden, tabId }: ViewBackdropProps) {
  const src = useViewSnapshot();
  // A foto é da aba em que foi tirada: trocou de aba por baixo do modal, ela não vale.
  const shot = useRef({ src, tabId });
  if (shot.current.src !== src) {
    shot.current = { src, tabId };
  }
  if (!src || hidden || shot.current.tabId !== tabId) {
    return null;
  }
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      data-testid="view-backdrop"
      className="pointer-events-none absolute left-0 top-0 h-full select-none"
    />
  );
}
