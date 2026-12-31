import { useCallback, useEffect, useRef, useState } from 'react';
import { type AgentsOverviewDto } from '@bento/core-domain';
import { latestOnly, shouldPoll } from '../model/sidebarState';

const POLL_INTERVAL_MS = 2000;

export interface AgentsOverviewState {
  readonly overview: AgentsOverviewDto | null;
  readonly error: string | null;
  readonly loading: boolean;
  /** Relê a lista agora. */
  readonly refresh: () => Promise<void>;
}

/**
 * Consulta o estado real das sessões enquanto `open` e a janela estiver visível. `refreshKey` mudando
 * (abas criadas, renomeadas, fechadas) refaz a consulta na hora.
 */
export function useAgentsOverview(open: boolean, intervalMs = POLL_INTERVAL_MS, refreshKey = ''): AgentsOverviewState {
  const [overview, setOverview] = useState<AgentsOverviewDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const asked = useRef(latestOnly());

  const refresh = useCallback(async () => {
    const isLatest = asked.current();
    const response = await window.bentoApi.agents.list();
    // Resposta de um pedido antigo não passa por cima da mais nova.
    if (!isLatest()) {
      return;
    }
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setError(null);
    // `generatedAt` muda a cada consulta; compara o resto para não redesenhar à toa.
    setOverview((current) =>
      current && JSON.stringify(current.workspaces) === JSON.stringify(response.data.workspaces)
        ? current
        : response.data
    );
  }, []);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    void refresh().finally(() => {
      if (!cancelled) {
        setLoading(false);
      }
    });
    const timer = window.setInterval(() => shouldPoll(true, document.hidden) && void refresh(), intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, refresh, intervalMs, refreshKey]);

  return { overview, error, loading, refresh };
}
