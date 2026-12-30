import { useCallback, useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { forgetProjectTabs } from '../model/projectTabsMemory';
import { CONFIRM_CLOSE_CODES } from '../model/tabShortcuts';

export interface TabClosingDeps {
  readonly setTabs: (tabs: ReadonlyArray<TaskTabDto>) => void;
  readonly setActiveTabId: (tabId: string | null) => void;
  readonly setError: (message: string | null) => void;
  /** Projeto na tela agora: a tela não remonta ao trocar de projeto. */
  readonly shownProject: { readonly current: string };
}

export interface TabClosingState {
  /** Abas que somem da barra assim que se clica no X; voltam se o fechamento for barrado. */
  readonly closingTabIds: ReadonlySet<string>;
  readonly dirtyTabPendingClose: TaskTabDto | null;
  readonly requestCloseTab: (tab: TaskTabDto) => Promise<void>;
  readonly confirmForceClose: () => Promise<void>;
  readonly cancelForceClose: () => void;
}

export function useTabClosing({ setTabs, setActiveTabId, setError, shownProject }: TabClosingDeps): TabClosingState {
  const [closingTabIds, setClosingTabIds] = useState<ReadonlySet<string>>(() => new Set());
  const [dirtyTabPendingClose, setDirtyTabPendingClose] = useState<TaskTabDto | null>(null);

  const markClosing = useCallback((tabId: string, closing: boolean) => {
    setClosingTabIds((current) => {
      const next = new Set(current);
      if (closing) {
        next.add(tabId);
      } else {
        next.delete(tabId);
      }
      return next;
    });
  }, []);

  const executeClose = useCallback(async (tab: TaskTabDto, force: boolean) => {
    setError(null);
    markClosing(tab.id, true);
    const response = await window.bentoApi.taskTabs.close(tab.id, force);
    markClosing(tab.id, false);
    if (!response.ok) {
      if (CONFIRM_CLOSE_CODES.has(response.error.code)) {
        setDirtyTabPendingClose(tab);
        return;
      }
      setError(response.error.message);
      return;
    }
    // Outro projeto na tela: as abas que sobraram não são dele; o guardado do antigo está velho.
    const elsewhere = tab.projectId !== shownProject.current;
    if (elsewhere || response.data.remainingTabs.length === 0) {
      forgetProjectTabs(tab.projectId);
    }
    if (elsewhere) {
      return;
    }
    setTabs(response.data.remainingTabs);
    setActiveTabId(response.data.nextActiveTabId);
  }, [markClosing, setTabs, setActiveTabId, setError, shownProject]);

  const requestCloseTab = useCallback((tab: TaskTabDto) => executeClose(tab, false), [executeClose]);

  const confirmForceClose = useCallback(async () => {
    if (!dirtyTabPendingClose) {
      return;
    }
    const target = dirtyTabPendingClose;
    setDirtyTabPendingClose(null);
    await executeClose(target, true);
  }, [dirtyTabPendingClose, executeClose]);

  const cancelForceClose = useCallback(() => setDirtyTabPendingClose(null), []);

  return { closingTabIds, dirtyTabPendingClose, requestCloseTab, confirmForceClose, cancelForceClose };
}
