export interface ViewBackdropProps {
  /** Foto da view do Theia enquanto ela está escondida por um menu ou modal. */
  readonly src: string | null;
}

export function ViewBackdrop({ src }: ViewBackdropProps) {
  if (!src) {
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
