import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { useCoverView } from '../../../shared/ui';
import { isNarrow, panelInset } from '../model/panelRoom';

const STORAGE_KEY = 'bento.servers-panel';

export function readSaved(): boolean {
  try {
    return (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { open?: unknown } | null)?.open === true;
  } catch {
    return false;
  }
}

/** Largura da janela e da lateral, que divide a linha com o painel. */
function useSideRoom(ref: RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState(() => ({ windowPx: window.innerWidth, leftPx: 0 }));
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) {
      return undefined;
    }
    const sidebar = parent.querySelector<HTMLElement>('[data-testid="workspace-sidebar"]');
    const observer = new ResizeObserver(() => setRoom({ windowPx: parent.clientWidth, leftPx: sidebar?.offsetWidth ?? 0 }));
    observer.observe(parent);
    if (sidebar) {
      observer.observe(sidebar);
    }
    return () => observer.disconnect();
  }, [ref]);
  return room;
}

/** Aberto ou encolhido (lembrado) e o espaço que o painel pede à direita. */
export function usePanelWidth(onInset: (widthPx: number) => void, takenPx: number) {
  const [savedOpen, setSavedOpen] = useState(readSaved);
  const rootRef = useRef<HTMLDivElement>(null);
  const narrow = isNarrow({ ...useSideRoom(rootRef), takenPx });
  // Em janela estreita começa sempre encolhido.
  const [openOver, setOpenOver] = useState(false);
  const open = narrow ? openOver : savedOpen;

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify({ open: savedOpen })), [savedOpen]);

  const setOpen = useCallback((value: boolean) => (narrow ? setOpenOver(value) : setSavedOpen(value)), [narrow]);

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

  const insetPx = panelInset(open, narrow);
  useEffect(() => onInset(insetPx), [insetPx, onInset]);

  return { rootRef, open, overlay, setOpen };
}
