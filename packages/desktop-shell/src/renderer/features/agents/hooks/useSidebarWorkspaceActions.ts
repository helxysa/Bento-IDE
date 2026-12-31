import { useRef, useState } from 'react';
import { type AgentsOverviewDto, type WorkspaceColor } from '@bento/core-domain';
import { createWorkspaceActions } from '../model/workspaceActions';

export interface SidebarWorkspaceActionsOptions {
  readonly overview: AgentsOverviewDto | null;
  readonly refresh: () => Promise<void>;
  readonly onColorChanged: (workspaceId: string, color: WorkspaceColor | null) => void;
}

/** Ordem e cor pela lateral: os mesmos comandos da primeira página, relendo a lista depois. */
export function useSidebarWorkspaceActions(options: SidebarWorkspaceActionsOptions) {
  const [error, setError] = useState<string | null>(null);
  // Sempre os valores do último desenho; a trava de "um por vez" é a mesma entre desenhos.
  const latest = useRef(options);
  latest.current = options;
  const [actions] = useState(() =>
    createWorkspaceActions({
      ids: () => latest.current.overview?.workspaces.map((workspace) => workspace.workspaceId) ?? [],
      reorder: (ids) => window.bentoApi.workspaces.reorder(ids),
      setColor: (workspaceId, color) => window.bentoApi.workspaces.setColor(workspaceId, color),
      refresh: () => latest.current.refresh(),
      onError: setError,
      onColorChanged: (workspaceId, color) => latest.current.onColorChanged(workspaceId, color)
    })
  );
  return { error, ...actions };
}
