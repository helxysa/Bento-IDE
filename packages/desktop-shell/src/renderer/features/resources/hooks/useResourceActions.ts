import { useCallback, useState } from 'react';
import { type IpcResponse } from '../../../../shared/contracts/ipc-response';
import { type RemovedTargets } from '../model/hideRemoved';

export interface ResourceActions {
  /** Alvos com ação em andamento (nome do container/volume ou pasta da worktree). */
  readonly pending: ReadonlySet<string>;
  readonly actionError: string | null;
  readonly setContainerRunning: (name: string, running: boolean) => void;
  readonly removeVolume: (name: string) => void;
  readonly removeWorktree: (directory: string, force: boolean) => void;
  /** Um item de "O que dá para liberar", pelo id (o main confere de novo). */
  readonly reclaim: (itemId: string) => void;
  /** Apagados com sucesso agora há pouco (somem da tela antes da releitura). */
  readonly removed: RemovedTargets;
}

/** Ações da tela Recursos; o main confere se o alvo é do projeto da aba. Depois de cada uma, relê; o que foi apagado some da tela na hora. */
export function useResourceActions(tabId: string | null, refresh: () => void): ResourceActions {
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<RemovedTargets>(new Map());

  const run = useCallback(
    (key: string, action: (tab: string) => Promise<IpcResponse<null>>, removes = false) => {
      if (!tabId) {
        return;
      }
      setActionError(null);
      setPending((current) => new Set(current).add(key));
      void action(tabId).then((response) => {
        setPending((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
        setActionError(response.ok ? null : response.error.message);
        if (response.ok && removes) {
          setRemoved((current) => new Map(current).set(key, Date.now()));
        }
        refresh();
      });
    },
    [tabId, refresh]
  );

  return {
    pending,
    actionError,
    removed,
    setContainerRunning: (name, running) => run(name, (tab) => window.bentoApi.resources.setContainerRunning(tab, name, running)),
    removeVolume: (name) => run(name, (tab) => window.bentoApi.resources.removeVolume(tab, name), true),
    removeWorktree: (directory, force) => run(directory, (tab) => window.bentoApi.resources.removeWorktree(tab, directory, force), true),
    reclaim: (itemId) => run(itemId, (tab) => window.bentoApi.resources.reclaim(tab, itemId), true)
  };
}
