import { useEffect, useMemo } from 'react';

/** Mouse parado tanto assim numa aba = intenção de abrir (passar por cima não carrega nada). */
export const HOVER_INTENT_MS = 250;

/** Um temporizador por vez: o último apontado vence. */
export function createHoverIntent(load: (projectId: string, tabId: string) => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return {
    cancel,
    enter: (projectId: string, tabId: string) => {
      cancel();
      timer = setTimeout(() => load(projectId, tabId), HOVER_INTENT_MS);
    }
  };
}

export interface TabHoverProps {
  readonly onMouseEnter: () => void;
  readonly onMouseLeave: () => void;
  readonly onMouseDown: () => void;
}

/** `skip`: a aba atual ou em renomeação não tem o que pré-carregar. */
export function hoverHandlers(intent: ReturnType<typeof createHoverIntent>, projectId: string, tabId: string, skip: boolean): TabHoverProps {
  return {
    onMouseEnter: () => (skip ? undefined : intent.enter(projectId, tabId)),
    onMouseLeave: intent.cancel,
    onMouseDown: intent.cancel
  };
}

function preloadTab(projectId: string, tabId: string): void {
  // Melhor esforço: o main recusa com pouca memória ou com outra pré-carga em curso.
  void window.bentoApi.taskTabs.preloadView(projectId, tabId, true).catch(() => undefined);
}

/** Pré-carga da aba sob o mouse, na barra e na lateral. */
export function useTabHover(projectId: string, tabId: string, skip: boolean): TabHoverProps {
  const intent = useMemo(() => createHoverIntent(preloadTab), []);
  useEffect(() => intent.cancel, [intent, skip]);
  return hoverHandlers(intent, projectId, tabId, skip);
}
