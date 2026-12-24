import { useEffect, useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type NewTabChoice } from '../../../../shared/contracts/task-tabs-ipc';
import { bootstrapProjectTabs } from '../model/bootstrapProjectTabs';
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
 * confirma com o main por trás (sem "Iniciando sessão"); primeira vez: espera só a lista, não a troca.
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
    void bootstrapProjectTabs(
      { list: () => window.bentoApi.taskTabs.list(projectId), setTabs, setActiveTabId, setError, openNewTab, switchTab, isCancelled: () => cancelled, finish },
      remembered?.activeTabId ?? null
    );
    return () => {
      cancelled = true;
    };
  }, [projectId, setTabs, setActiveTabId, setError, openNewTab, switchTab]);

  return loading;
}
