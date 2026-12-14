import { useEffect, useRef, useState } from 'react';
import { type ProjectResourcesDto } from '@bento/core-domain';

const POLL_INTERVAL_MS = 4000;

export interface ProjectResourcesState {
  readonly resources: ProjectResourcesDto | null;
  readonly error: string | null;
}

/** Lê os recursos do projeto da aba a cada 4 s, só com a tela aberta; uma leitura por vez. */
export function useProjectResources(open: boolean, tabId: string | null): ProjectResourcesState {
  const [resources, setResources] = useState<ProjectResourcesDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!open || !tabId) {
      return undefined;
    }
    let cancelled = false;
    const refresh = async () => {
      if (inFlight.current) {
        return;
      }
      inFlight.current = true;
      const response = await window.bentoApi.resources.get(tabId).finally(() => {
        inFlight.current = false;
      });
      if (cancelled) {
        return;
      }
      setError(response.ok ? null : response.error.message);
      if (response.ok) {
        setResources(response.data);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, tabId]);

  return { resources, error };
}
