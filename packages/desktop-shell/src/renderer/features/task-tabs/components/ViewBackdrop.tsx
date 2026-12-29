import { useViewSnapshot } from '../hooks/useIdeViewCover';

export interface ViewBackdropProps {
  /** O Quadro ocupa o lugar da view: sem foto atrás dele. */
  readonly hidden: boolean;
}

export function ViewBackdrop({ hidden }: ViewBackdropProps) {
  const src = useViewSnapshot();
  if (!src || hidden) {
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
