import { useCallback } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/ipc-response';
import { tagChange } from '../../../shared/ui';
import { saveTabName } from '../model/tabTitleChanges';

export interface TabTitlesDeps {
  readonly setTabs: (update: (current: ReadonlyArray<TaskTabDto>) => ReadonlyArray<TaskTabDto>) => void;
  readonly setError: (message: string | null) => void;
}

/** Nome e tag da aba, pela barra ou pela lateral (também de aba de outro projeto). */
export function useTabTitles({ setTabs, setError }: TabTitlesDeps) {
  const apply = useCallback(
    (response: IpcResponse<TaskTabDto>) => {
      if (!response.ok) {
        setError(response.error.message);
        return;
      }
      setTabs((current) => current.map((tab) => (tab.id === response.data.id ? response.data : tab)));
    },
    [setTabs, setError]
  );
  const renameTab = useCallback(async (tabId: string, title: string) => {
    apply(await saveTabName(window.bentoApi.taskTabs, tabId, title));
  }, [apply]);
  const setTabTag = useCallback(async (tab: { readonly id: string; readonly title: string }, tag: string | null) => {
    const change = tagChange(tab.title, tag);
    apply(await window.bentoApi.taskTabs.setTag(tab.id, change.tag, change.title));
  }, [apply]);
  return { renameTab, setTabTag };
}
