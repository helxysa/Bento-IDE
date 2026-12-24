import { useCallback, useEffect, useRef, useState } from 'react';
import { type ProjectResourcesDto } from '@bento/core-domain';

const POLL_INTERVAL_MS = 4000;

export interface ProjectResourcesState {
  readonly resources: ProjectResourcesDto | null;
  readonly error: string | null;
  /** Ainda é a última leitura guardada (a nova está chegando). */
  readonly fromCache: boolean;
  /** Lê de novo agora (depois de uma ação). */
  readonly refresh: () => void;
}

/**
 * Lê os recursos do projeto da aba só com a tela aberta: a cada 4 s (CPU e RAM) e na hora em que o
 * Docker avisa que um container ou volume mudou. Uma leitura por vez; pedido no meio vira mais uma.
 * Ao abrir, mostra na hora a última leitura guardada do projeto enquanto a nova chega.
 */
export function useProjectResources(open: boolean, tabId: string | null): ProjectResourcesState {
  const [resources, setResources] = useState<ProjectResourcesDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const inFlight = useRef(false);
  const again = useRef(false);
  const refreshRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!open || !tabId) {
      return undefined;
    }
    let cancelled = false;
    let gotFresh = false;
    const refresh = async (): Promise<void> => {
      if (inFlight.current) {
        again.current = true;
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
        gotFresh = true;
        setResources(response.data);
        setFromCache(false);
      }
      if (again.current) {
        again.current = false;
        void refresh();
      }
    };
    refreshRef.current = () => void refresh();
    // Outra aba pode ser de outro projeto: nada da leitura anterior fica na tela.
    setResources(null);
    void window.bentoApi.resources.lastReading(tabId).then((response) => {
      if (!cancelled && !gotFresh && response.ok && response.data) {
        setResources(response.data);
        setFromCache(true);
      }
    });
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    const stopWatching = window.bentoApi.resources.watchChanges(() => void refresh());
    return () => {
      cancelled = true;
      refreshRef.current = () => undefined;
      window.clearInterval(timer);
      stopWatching();
    };
  }, [open, tabId]);

  const refresh = useCallback(() => refreshRef.current(), []);
  return { resources, error, fromCache, refresh };
}
