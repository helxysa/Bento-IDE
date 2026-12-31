import { useEffect } from 'react';
import { type NewTabName, takeNewTabRequest, useNewTabRequested } from '../../../shared/ui';

/** Atende o pedido de aba da lateral quando o projeto está pronto para receber. */
export function useRequestedTab(projectId: string, ready: boolean, run: (name: NewTabName) => void): void {
  const requested = useNewTabRequested();
  useEffect(() => {
    const name = ready ? takeNewTabRequest(projectId) : null;
    if (name) {
      run(name);
    }
    // `run` muda a cada render; o pedido é consumido uma vez só.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requested, ready, projectId]);
}
