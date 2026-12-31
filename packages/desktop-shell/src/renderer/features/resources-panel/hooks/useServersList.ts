import { useCallback, useEffect, useRef, useState } from 'react';
import { type ServersDto } from '@bento/core-domain';

export interface ServersListRequest {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly open: boolean;
  /** Muda quando abre ou fecha aba: relê. */
  readonly tabsKey: string;
  /** Confirmação aberta: não troca o que está sendo confirmado. */
  readonly paused: boolean;
}

const REFRESH_MS = 10_000;

/** Lê na abertura, ao trocar de projeto ou de abas e, com o painel aberto e à vista, a cada 10 s. */
export function useServersList({ workspaceId, projectId, open, tabsKey, paused }: ServersListRequest) {
  const [list, setList] = useState<ServersDto | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  // Quem relê depois de um comando demorado pede o projeto de agora, não o do clique.
  const request = useRef({ workspaceId, projectId, open });
  request.current = { workspaceId, projectId, open };

  const refresh = useCallback(async () => {
    latest.current += 1;
    const turn = latest.current;
    const response = await window.bentoApi.taskTabs.servers.list(request.current).catch(() => null);
    if (turn !== latest.current) {
      return;
    }
    const data = response?.ok && response.data.ok ? response.data : null;
    setFailed(data === null);
    if (data) {
      setList(data);
    }
  }, []);

  useEffect(() => setList(null), [workspaceId, projectId]);
  useEffect(() => void refresh(), [refresh, workspaceId, projectId, open, tabsKey]);
  useEffect(() => {
    if (!open || paused) {
      return undefined;
    }
    const timer = setInterval(() => void (document.visibilityState === 'visible' && refresh()), REFRESH_MS);
    return () => clearInterval(timer);
  }, [open, paused, refresh]);

  return { list, failed, refresh };
}
