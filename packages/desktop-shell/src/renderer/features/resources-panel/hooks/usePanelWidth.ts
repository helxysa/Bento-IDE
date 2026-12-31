import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { useCoverView } from '../../../shared/ui';
import { isNarrow } from '../model/panelRoom';

export const COLLAPSED_PX = 32;
export const PANEL_LIMITS = { min: 260, max: 360 } as const;
const DEFAULT_PX = 280;
const STORAGE_KEY = 'bento.servers-panel';

interface Saved {
  readonly open: boolean;
  readonly widthPx: number;
}

function readSaved(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Saved>;
    return { open: saved.open === true, widthPx: Number(saved.widthPx) || DEFAULT_PX };
  } catch {
    return { open: false, widthPx: DEFAULT_PX };
  }
}

/** Largura da área onde o painel está: a janela menos a lateral. */
function useParentWidth(ref: RefObject<HTMLElement | null>): number {
  const [widthPx, setWidthPx] = useState(() => window.innerWidth);
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) {
      return undefined;
    }
    const observer = new ResizeObserver(() => setWidthPx(parent.clientWidth));
    observer.observe(parent);
    return () => observer.disconnect();
  }, [ref]);
  return widthPx;
}

/** Aberto ou recolhido, largura lembrada e o quanto de espaço o painel pede à direita. */
export function usePanelWidth(onInset: (widthPx: number) => void, takenPx: number) {
  const [saved, setSaved] = useState(readSaved);
  const rootRef = useRef<HTMLDivElement>(null);
  const roomPx = useParentWidth(rootRef);
  const narrow = isNarrow(roomPx, takenPx, saved.widthPx);
  // Em janela estreita começa sempre recolhido.
  const [openOver, setOpenOver] = useState(false);
  const open = narrow ? openOver : saved.open;

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)), [saved]);

  const setOpen = useCallback((value: boolean) => (narrow ? setOpenOver(value) : setSaved((current) => ({ ...current, open: value }))), [narrow]);
  const setWidth = useCallback((widthPx: number) => setSaved((current) => ({ ...current, widthPx })), []);

  const overlay = narrow && open;
  useCoverView(overlay);
  useEffect(() => {
    if (!overlay) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpenOver(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlay]);

  const insetPx = open && !narrow ? saved.widthPx : COLLAPSED_PX;
  useEffect(() => onInset(insetPx), [insetPx, onInset]);

  return { rootRef, open, overlay, widthPx: saved.widthPx, setOpen, setWidth };
}
