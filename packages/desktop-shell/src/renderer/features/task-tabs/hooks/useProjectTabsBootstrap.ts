import { useEffect, useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type NewTabChoice } from '../../../../shared/contracts/task-tabs-ipc';
import { hasNewTabRequest } from '../../../shared/ui';
import { bootstrapProjectTabs } from '../model/bootstrapProjectTabs';
import { dropMissingRequest, preferredTabOf, recallProjectTabs } from '../model/projectTabsMemory';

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
export function useProjectTabsBootstrap(deps: ProjectTabsBootstrapDeps): { readonly loading: boolean; readonly ready: boolean } {
  const { projectId, setTabs, setActiveTabId, setError, openNewTab, switchTab } = deps;
  const [loading, setLoading] = useState<boolean>(() => recallProjectTabs(projectId) === null);

  const [readyProject, setReadyProject] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setReadyProject(null);
    const remembered = recallProjectTabs(projectId);
    const wanted = preferredTabOf(projectId) ?? remembered?.activeTabId ?? null;
    if (remembered) {
      setTabs(remembered.tabs);
      setActiveTabId(wanted);
    } else {
      // Sem lembrança, a barra não pode ficar com as abas do projeto anterior.
      setTabs([]);
      setActiveTabId(null);
    }
    setLoading(remembered === null);
    setError(null);
    const finish = () => {
      if (!cancelled) {
        setLoading(false);
      }
    };
    void bootstrapProjectTabs(
      {
        list: async () => {
          const response = await window.bentoApi.taskTabs.list(projectId);
          if (response.ok) {
            dropMissingRequest(projectId, response.data);
          }
          return response;
        },
        setTabs, setError, switchTab, isCancelled: () => cancelled, finish,
        // Aba pedida pela lateral: quem cria é o "+" (pergunta a base), e não nasce uma segunda.
        openNewTab: async () => (hasNewTabRequest(projectId) ? undefined : openNewTab()) },
      wanted
    ).finally(() => (cancelled ? undefined : setReadyProject(projectId)));
    return () => {
      cancelled = true;
    };
  }, [projectId, setTabs, setActiveTabId, setError, openNewTab, switchTab]);

  return { loading, ready: readyProject === projectId };
}
