import { useEffect, useState } from 'react';
import { type ConsumptionDto } from '@bento/core-domain';
import { startPolling } from '../model/polling';

const REFRESH_MS = 10_000;

/** Consumo do projeto, só com o painel aberto; separado da lista, que não espera o Docker. */
export function useConsumption(workspaceId: string, projectId: string, open: boolean, changes: string) {
  const [consumption, setConsumption] = useState<ConsumptionDto | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setConsumption(null);
    setFailed(false);
  }, [workspaceId, projectId]);

  useEffect(() => {
    let current = true;
    const read = async () => {
      const response = await window.bentoApi.taskTabs.servers.consumption({ workspaceId, projectId }).catch(() => null);
      if (!current) {
        return;
      }
      setFailed(!response?.ok);
      if (response?.ok) {
        setConsumption(response.data);
      }
    };
    const stop = startPolling(open, read, REFRESH_MS, () => document.visibilityState === 'visible');
    return () => {
      current = false;
      stop();
    };
  }, [workspaceId, projectId, open, changes]);

  return { consumption, consumptionFailed: failed };
}
