import { useCallback, useEffect, useState } from 'react';
import { type ClaudeToolDto, type ClaudeToolsDto } from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/ipc-response';

export interface ClaudeToolsState {
  readonly tools: ClaudeToolsDto | null;
  readonly error: string | null;
  readonly toggle: (item: ClaudeToolDto) => void;
}

/** Extensões do Claude da aba ativa; relidas ao trocar de aba e ao abrir o painel. */
export function useClaudeTools(tabId: string | null, panelOpen: boolean): ClaudeToolsState {
  const [tools, setTools] = useState<ClaudeToolsDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((response: IpcResponse<ClaudeToolsDto>) => {
    setError(response.ok ? null : response.error.message);
    if (response.ok) {
      setTools(response.data);
    }
  }, []);

  useEffect(() => {
    if (!tabId) {
      return undefined;
    }
    let cancelled = false;
    void window.bentoApi.claudeTools.get(tabId).then((response) => !cancelled && apply(response));
    return () => {
      cancelled = true;
    };
  }, [tabId, panelOpen, apply]);

  return {
    tools,
    error,
    toggle: (item) => {
      if (tabId) {
        void window.bentoApi.claudeTools.set(tabId, item.kind, item.name, !item.enabled).then(apply);
      }
    }
  };
}
