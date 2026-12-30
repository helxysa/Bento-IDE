import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { rememberProject, setExpanded, setSidebarOpen, sidebarOpen, sidebarShown, NARROW_WINDOW_PX } from '../model/sidebarState';

export const SIDEBAR_OPEN_PX = 224;
export const SIDEBAR_CLOSED_PX = 28;

const windowWidth = (): number => globalThis.window?.innerWidth ?? NARROW_WINDOW_PX;

/** Aberta ou encolhida, e o recuo da view do Theia, que é nativa e passaria por cima (R89). */
export function useSidebarShown() {
  const [width, setWidth] = useState(windowWidth);
  const [openedWhileNarrow, setOpenedWhileNarrow] = useState(false);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const narrow = width < NARROW_WINDOW_PX;

  useEffect(() => {
    const onResize = () => setWidth(windowWidth());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => setOpenedWhileNarrow(false), [narrow]);

  const shown = sidebarShown(sidebarOpen(), width, openedWhileNarrow);
  useEffect(() => {
    void window.bentoApi.taskTabs.setLeftInset(shown ? SIDEBAR_OPEN_PX : SIDEBAR_CLOSED_PX);
  }, [shown]);
  useEffect(() => () => void window.bentoApi.taskTabs.setLeftInset(0), []);

  const toggle = useCallback(() => {
    if (narrow) {
      setOpenedWhileNarrow((open) => !open);
      return;
    }
    setSidebarOpen(!sidebarOpen());
    rerender();
  }, [narrow]);
  return { shown, toggle };
}

/** Workspaces expandidos: entrar num deles o deixa aberto; só a seta fecha. */
export function useExpandedWorkspaces(workspaceId: string, projectId: string) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const entered = useRef<string | null>(null);
  if (entered.current !== workspaceId) {
    entered.current = workspaceId;
    setExpanded(workspaceId, true);
  }
  useEffect(() => rememberProject(workspaceId, projectId), [workspaceId, projectId]);
  return useCallback((id: string, expanded: boolean) => {
    setExpanded(id, expanded);
    rerender();
  }, []);
}
