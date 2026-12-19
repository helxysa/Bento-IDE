import { useEffect, useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type NewTabChoice } from '../../../../shared/contracts/task-tabs-ipc';
import { recallProjectTabs } from '../model/projectTabsMemory';

export interface ProjectTabsBootstrapDeps {
  readonly projectId: string;
  readonly setTabs: (tabs: ReadonlyArray<TaskTabDto>) => void;
  readonly setActiveTabId: (tabId: string | null) => void;
  readonly setError: (message: string | null) => void;
  readonly openNewTab: (choice?: NewTabChoice) => Promise<void>;
  readonly switchTab: (tabId: string) => Promise<void>;
}

/**
 * Abre as abas do projeto. Projeto já visto nesta sessão: mostra as abas guardadas na hora e só
 * confirma com o main por trás (sem "Iniciando sessão"); primeira vez: espera a lista.
 */
export function useProjectTabsBootstrap(deps: ProjectTabsBootstrapDeps): boolean {
  const { projectId, setTabs, setActiveTabId, setError, openNewTab, switchTab } = deps;
  const [loading, setLoading] = useState<boolean>(() => recallProjectTabs(projectId) === null);

  useEffect(() => {
    let cancelled = false;
    const remembered = recallProjectTabs(projectId);
    if (remembered) {
      setTabs(remembered.tabs);
      setActiveTabId(remembered.activeTabId);
    }
    setLoading(remembered === null);
    setError(null);
    const finish = () => {
      if (!cancelled) {
        setLoading(false);
      }
    };
    const bootstrap = async () => {
      const listResponse = await window.bentoApi.taskTabs.list(projectId);
      if (cancelled) {
        return;
      }
      if (!listResponse.ok) {
        setError(listResponse.error.message);
        finish();
        return;
      }
      if (listResponse.data.length === 0) {
        await openNewTab();
        finish();
        return;
      }
      setTabs(listResponse.data);
      const preferred =
        listResponse.data.find((tab) => tab.id === remembered?.activeTabId) ??
        listResponse.data.find((tab) => tab.status === 'active') ??
        listResponse.data[0];
      if (preferred) {
        await switchTab(preferred.id);
      }
      finish();
    };
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [projectId, setTabs, setActiveTabId, setError, openNewTab, switchTab]);

  return loading;
}
