import { useEffect, useState } from 'react';
import { type BoardDigest } from '@bento/core-domain';

/** Lista do workspace gravada no registro; a resposta do main é a lista já limpa. */
export function useReminders(workspaceId: string, initial: ReadonlyArray<string>) {
  const [reminders, setReminders] = useState<ReadonlyArray<string>>(initial);
  const key = initial.join('\n');
  useEffect(() => setReminders(key ? key.split('\n') : []), [key]);
  const save = async (next: ReadonlyArray<string>) => {
    setReminders(next);
    const response = await window.bentoApi.workspaces.setReminders(workspaceId, next);
    if (response.ok) {
      setReminders(response.data.reminders ?? []);
    }
  };
  return { reminders, save };
}

/** Itens do Quadro do workspace que contêm o texto (lido no main, só texto). */
export function useBoardDigest(workspaceId: string, reminder: string): { readonly digest: BoardDigest | null; readonly error: string | null } {
  const [digest, setDigest] = useState<BoardDigest | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void window.bentoApi.agents.boardDigest(workspaceId, reminder).then((response) => {
      if (!alive) {
        return;
      }
      if (response.ok) {
        setDigest(response.data);
      } else {
        setError(response.error.message);
      }
    });
    return () => {
      alive = false;
    };
  }, [workspaceId, reminder]);
  return { digest, error };
}
