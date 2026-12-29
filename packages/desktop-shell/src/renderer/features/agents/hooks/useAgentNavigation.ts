import { useCallback } from 'react';
import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { type AgentTarget } from '../types';

export interface ResolvedAgentTarget {
  readonly workspace: WorkspaceDto;
  readonly project: ProjectDto;
  readonly tabId: string | null;
  readonly showCli?: boolean;
}

/** Workspace e projeto do alvo; sem projeto, o primeiro do workspace. */
export function resolveAgentTarget(workspaces: ReadonlyArray<WorkspaceDto>, target: AgentTarget): ResolvedAgentTarget | null {
  const workspace = workspaces.find((item) => item.id === target.workspaceId);
  const project = target.projectId ? workspace?.projects.find((item) => item.id === target.projectId) : workspace?.projects[0];
  return workspace && project ? { workspace, project, tabId: target.tabId, ...(target.showCli === undefined ? {} : { showCli: target.showCli }) } : null;
}

/** Transforma o alvo clicado nos objetos que o shell precisa para abrir o projeto. */
export function useAgentNavigation(): { resolve: (target: AgentTarget) => Promise<ResolvedAgentTarget | null> } {
  const resolve = useCallback(async (target: AgentTarget): Promise<ResolvedAgentTarget | null> => {
    const response = await window.bentoApi.workspaces.list();
    return response.ok ? resolveAgentTarget(response.data, target) : null;
  }, []);
  return { resolve };
}
