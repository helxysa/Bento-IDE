import { useEffect, useRef } from 'react';

/** Popover ou painel por cima do Theia: avisa a página para esconder a view (com foto) e trazer de volta. */
export function useOverlayWhile(open: boolean, onToggle: (isOpen: boolean) => void): void {
  const shown = useRef(false);
  const toggleRef = useRef(onToggle);
  toggleRef.current = onToggle;
  useEffect(() => {
    if (shown.current !== open) {
      shown.current = open;
      toggleRef.current(open);
    }
  }, [open]);
  // Saiu da tela aberto (troca de projeto): a view do Theia volta.
  useEffect(() => () => void (shown.current && toggleRef.current(false)), []);
}
