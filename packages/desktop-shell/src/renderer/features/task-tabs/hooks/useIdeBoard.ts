import { useCallback, useEffect, useState } from 'react';
import { useCoverView } from '../../../shared/ui';

export interface IdeBoardController {
  readonly activeTabId: string | null;
  readonly switchTab: (tabId: string) => Promise<void>;
}

/** Quadro do workspace na área da IDE, abaixo da barra e das abas, com a view do Theia coberta. */
export function useIdeBoard({ activeTabId, switchTab }: IdeBoardController) {
  const [open, setOpen] = useState(false);
  useCoverView(open);

  // Outra aba ficou ativa (nova aba, lateral): o quadro dá lugar a ela.
  useEffect(() => setOpen(false), [activeTabId]);

  const switchTabClosingBoard = useCallback(
    async (tabId: string) => {
      setOpen(false);
      await switchTab(tabId);
    },
    [switchTab]
  );

  const toggle = useCallback(() => setOpen((value) => !value), []);
  const close = useCallback(() => setOpen(false), []);
  const show = useCallback(() => setOpen(true), []);

  return { open, toggle, close, show, switchTab: switchTabClosingBoard };
}
