import { useCallback, useEffect, useRef, useState } from 'react';

const SAVE_DELAY_MS = 800;

export type AgentBoardLoad =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly scene: string | null }
  | { readonly status: 'error'; readonly message: string };

/** Quadro de um workspace: abre uma vez e grava as mudanças com atraso, sempre no mesmo workspace. */
export function useAgentBoardStore(workspaceId: string) {
  const [load, setLoad] = useState<AgentBoardLoad>({ status: 'loading' });
  const [saveError, setSaveError] = useState<string | null>(null);
  const pending = useRef<(() => string) | null>(null);
  const timer = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    const serialize = pending.current;
    pending.current = null;
    if (serialize) {
      void window.bentoApi.agents
        .saveBoard(workspaceId, serialize())
        .then((response) => setSaveError(response.ok ? null : response.error.message));
    }
  }, [workspaceId]);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: 'loading' });
    void window.bentoApi.agents.loadBoard(workspaceId).then((response) => {
      if (!cancelled) {
        setLoad(response.ok ? { status: 'ready', scene: response.data } : { status: 'error', message: response.error.message });
      }
    });
    // Ao sair (fechar a Central ou trocar de workspace) grava o que faltou neste mesmo workspace.
    return () => {
      cancelled = true;
      flush();
    };
  }, [workspaceId, flush]);

  /** Guarda como serializar (barato) e só serializa e grava quando a pessoa para de mexer. */
  const scheduleSave = useCallback(
    (serialize: () => string) => {
      pending.current = serialize;
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
      }
      timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush]
  );

  return { load, saveError, scheduleSave };
}
