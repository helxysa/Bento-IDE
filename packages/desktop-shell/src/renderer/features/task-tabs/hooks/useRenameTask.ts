import { useCallback } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { saveTaskName } from '../model/tabTitleChanges';

/**
 * "Renomear tarefa": a aba e as branches dela trocam juntas no main; a barra relê a lista do projeto
 * (outra aba na mesma worktree também passa a mostrar a branch nova).
 */
export function useRenameTask(
  projectId: string,
  setTabs: (tabs: ReadonlyArray<TaskTabDto>) => void
): (tabId: string, title: string) => Promise<string | null> {
  return useCallback(
    async (tabId: string, title: string) => {
      const response = await saveTaskName(window.bentoApi.taskTabs, tabId, title);
      // Relê também na falha: a tag digitada pode já ter sido gravada.
      const list = await window.bentoApi.taskTabs.list(projectId);
      if (list.ok) {
        setTabs(list.data);
      }
      return response.ok ? null : response.error.message;
    },
    [projectId, setTabs]
  );
}
