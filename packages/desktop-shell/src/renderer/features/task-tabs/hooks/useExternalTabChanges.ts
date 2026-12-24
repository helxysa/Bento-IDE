import { useEffect } from 'react';
import { type TaskTabDto } from '@bento/core-domain';

/**
 * Abas que o Claude abriu ou mudou pelo MCP (`open_tab`, `create_worktree`): a barra relê a lista
 * do projeto. A aba ativa continua a mesma (a nova fica em segundo plano até a pessoa entrar).
 */
export function useExternalTabChanges(projectId: string, setTabs: (tabs: ReadonlyArray<TaskTabDto>) => void): void {
  useEffect(
    () =>
      window.bentoApi.taskTabs.onTabsChanged((event) => {
        if (event.projectId !== projectId) {
          return;
        }
        void window.bentoApi.taskTabs.list(projectId).then((response) => {
          if (response.ok) {
            setTabs(response.data);
          }
        });
      }),
    [projectId, setTabs]
  );
}
