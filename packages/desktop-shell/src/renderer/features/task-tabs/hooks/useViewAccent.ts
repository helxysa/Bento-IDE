import { useEffect } from 'react';
import { type WorkspaceColor } from '@bento/core-domain';
import { accentCss } from '../../../../shared/contracts/accent';

/** A cor do workspace na janela do Bento e na view da aba aberta; nada espera a resposta. */
export function useViewAccent(color: WorkspaceColor | null, activeTabId: string | null): void {
  useEffect(() => {
    document.documentElement.style.setProperty('--bento-accent', accentCss(color));
    if (activeTabId) {
      void window.bentoApi.taskTabs.setAccent(activeTabId, color);
    }
  }, [color, activeTabId]);
}
