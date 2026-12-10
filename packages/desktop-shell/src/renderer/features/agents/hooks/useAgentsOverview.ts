import { useCallback, useEffect, useState } from 'react';
import { type AgentsOverviewDto } from '@bento/core-domain';

const POLL_INTERVAL_MS = 2000;

export interface AgentsOverviewState {
  readonly overview: AgentsOverviewDto | null;
  readonly error: string | null;
  readonly loading: boolean;
}

/** Consulta o estado real das sessões a cada 2 s, só enquanto a Central estiver aberta. */
export function useAgentsOverview(open: boolean): AgentsOverviewState {
  const [overview, setOverview] = useState<AgentsOverviewDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    const response = await window.bentoApi.agents.list();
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
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, refresh]);

  return { overview, error, loading };
}
