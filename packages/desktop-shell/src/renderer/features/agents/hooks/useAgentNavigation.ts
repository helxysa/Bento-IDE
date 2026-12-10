import { useCallback } from 'react';
import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { type AgentTarget } from '../types';

export interface ResolvedAgentTarget {
  readonly workspace: WorkspaceDto;
  readonly project: ProjectDto;
  readonly tabId: string;
}

/** Transforma o alvo clicado na Central nos objetos que o shell precisa para abrir o projeto. */
export function useAgentNavigation(): { resolve: (target: AgentTarget) => Promise<ResolvedAgentTarget | null> } {
  const resolve = useCallback(async (target: AgentTarget): Promise<ResolvedAgentTarget | null> => {
    const response = await window.bentoApi.workspaces.list();
    if (!response.ok) {
      return null;
    }
    const workspace = response.data.find((item) => item.id === target.workspaceId);
    const project = workspace?.projects.find((item) => item.id === target.projectId);
    return workspace && project ? { workspace, project, tabId: target.tabId } : null;
  }, []);
  return { resolve };
}
