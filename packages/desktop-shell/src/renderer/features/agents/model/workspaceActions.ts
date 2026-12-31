import { type WorkspaceColor } from '@bento/core-domain';
import { movedOrder } from '../../../shared/ui/workspaceOrder';

type Outcome = { readonly ok: true } | { readonly ok: false; readonly error: { readonly message: string } };

export interface WorkspaceActionsPorts {
  /** Ids de todos os workspaces, na ordem da tela. */
  readonly ids: () => ReadonlyArray<string>;
  readonly reorder: (ids: ReadonlyArray<string>) => Promise<Outcome>;
  readonly setColor: (workspaceId: string, color: WorkspaceColor | null) => Promise<Outcome>;
  readonly refresh: () => Promise<void>;
  readonly onError: (message: string | null) => void;
  readonly onColorChanged: (workspaceId: string, color: WorkspaceColor | null) => void;
}

/** Ordem e cor: um clique por vez, e a lista relida antes do próximo (senão a ordem viria velha). */
export function createWorkspaceActions(ports: WorkspaceActionsPorts) {
  let busy = false;
  const run = async (call: () => Promise<Outcome>, after?: () => void): Promise<void> => {
    if (busy) {
      return;
    }
    busy = true;
    ports.onError(null);
    try {
      const response = await call();
      if (response.ok) {
        after?.();
      } else {
        ports.onError(response.error.message);
      }
      await ports.refresh();
    } finally {
      busy = false;
    }
  };
  return {
    move: async (workspaceId: string, delta: -1 | 1): Promise<void> => {
      const ids = ports.ids();
      const next = movedOrder(ids, workspaceId, { delta });
      if (next.join() !== ids.join()) {
        await run(() => ports.reorder(next));
      }
    },
    color: (workspaceId: string, color: WorkspaceColor | null): Promise<void> =>
      run(() => ports.setColor(workspaceId, color), () => ports.onColorChanged(workspaceId, color))
  };
}
