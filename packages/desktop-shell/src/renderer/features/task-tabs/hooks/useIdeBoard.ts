import { useCallback, useEffect, useState } from 'react';

export interface IdeBoardController {
  readonly activeTabId: string | null;
  readonly hideViews: () => Promise<void>;
  readonly switchTab: (tabId: string) => Promise<void>;
}

/**
 * Quadro do workspace na área da IDE, abaixo da barra e das abas. A view do Theia fica por cima do
 * renderer, então abrir esconde a view e fechar volta para a aba que estava à vista.
 */
export function useIdeBoard({ activeTabId, hideViews, switchTab }: IdeBoardController) {
  const [open, setOpen] = useState(false);

  // Outra aba ficou ativa (nova aba, Central de Agentes): a view dela já voltou por cima.
  useEffect(() => setOpen(false), [activeTabId]);

  const switchTabClosingBoard = useCallback(
    async (tabId: string) => {
      setOpen(false);
      await switchTab(tabId);
    },
    [switchTab]
  );

  const toggle = useCallback(async () => {
    if (!open) {
      setOpen(true);
      await hideViews();
      return;
    }
    setOpen(false);
    if (activeTabId) {
      await switchTab(activeTabId);
    }
  }, [open, activeTabId, hideViews, switchTab]);

  return { open, toggle, switchTab: switchTabClosingBoard };
}
