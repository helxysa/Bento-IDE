import { useCallback, useEffect, useRef } from 'react';
import { lastOpenedProjectId, recallProjectTabs } from '../model/projectTabsMemory';

/** Mouse parado tanto assim num workspace = intenção de abrir (passar por cima não carrega nada). */
const HOVER_INTENT_MS = 250;

function preloadProject(projectId: string): void {
  const preferredTabId = recallProjectTabs(projectId)?.activeTabId ?? undefined;
  // Melhor esforço: o main recusa com memória apertada ou com outra pré-carga em curso.
  void window.bentoApi.taskTabs.preloadView(projectId, preferredTabId).catch(() => undefined);
}

export interface ViewPreload {
  readonly onHoverProject: (projectId: string | undefined) => void;
  readonly onLeave: () => void;
}

/**
 * View pronta antes do clique, na tela de Workspaces: ao abrir a tela, a aba do último projeto
 * usado; ao parar o mouse num workspace, a aba que ele abriria.
 */
export function useViewPreload(): ViewPreload {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onLeave = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);
  const onHoverProject = useCallback(
    (projectId: string | undefined) => {
      onLeave();
      if (projectId) {
        timer.current = setTimeout(() => preloadProject(projectId), HOVER_INTENT_MS);
      }
    },
    [onLeave]
  );
  useEffect(() => {
    const last = lastOpenedProjectId();
    if (last) {
      preloadProject(last);
    }
    return onLeave;
  }, [onLeave]);
  return { onHoverProject, onLeave };
}
