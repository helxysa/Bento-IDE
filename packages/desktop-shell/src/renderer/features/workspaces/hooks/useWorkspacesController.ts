import { useCallback, useEffect, useState } from 'react';
import { type ProjectDto, type WorkspaceColor, type WorkspaceDto } from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';

export interface WorkspacesControllerState {
  readonly workspaces: ReadonlyArray<WorkspaceDto>;
  readonly selectedWorkspaceId: string | null;
  readonly selectedProjectId: string | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly clearError: () => void;
  readonly selectWorkspace: (workspaceId: string) => void;
  readonly selectProject: (workspaceId: string, projectId: string) => void;
  readonly createWorkspace: (name: string) => Promise<IpcResponse<WorkspaceDto>>;
  /** Retorna o projeto recém-vinculado (ou null se cancelou/falhou). */
  readonly pickAndAttachProject: (workspaceId: string) => Promise<ProjectDto | null>;
  readonly applyWorkspace: (workspace: WorkspaceDto) => void;
  readonly removeProject: (workspaceId: string, projectId: string) => Promise<void>;
  readonly deleteWorkspace: (workspaceId: string) => Promise<void>;
  /** Nova ordem (todos os ids); aparece na hora e é gravada (Central de Agentes e busca seguem). */
  readonly reorderWorkspaces: (orderedIds: ReadonlyArray<string>) => Promise<void>;
  readonly setWorkspaceColor: (workspaceId: string, color: WorkspaceColor | null) => Promise<void>;
}

function replaceWorkspace(
  list: ReadonlyArray<WorkspaceDto>,
  updated: WorkspaceDto
): ReadonlyArray<WorkspaceDto> {
  return list.map((item) => (item.id === updated.id ? updated : item));
}

export function useWorkspacesController(): WorkspacesControllerState {
  const [workspaces, setWorkspaces] = useState<ReadonlyArray<WorkspaceDto>>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    const response = await window.bentoApi.workspaces.list();
    if (!response.ok) {
      setError(response.error.message);
      setLoading(false);
      return;
    }

    setWorkspaces(response.data);
    setSelectedWorkspaceId((current) => current ?? response.data[0]?.id ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  const clearError = useCallback(() => setError(null), []);

  const selectWorkspace = useCallback((workspaceId: string) => {
    setSelectedWorkspaceId(workspaceId);
    setSelectedProjectId(null);
  }, []);

  const selectProject = useCallback((workspaceId: string, projectId: string) => {
    setSelectedWorkspaceId(workspaceId);
    setSelectedProjectId(projectId);
  }, []);

  const createWorkspace = useCallback(async (name: string) => {
    setError(null);
    const response = await window.bentoApi.workspaces.create(name);
    if (response.ok) {
      setWorkspaces((prev) => [...prev, response.data]);
      setSelectedWorkspaceId(response.data.id);
      setSelectedProjectId(null);
    }
    return response;
  }, []);

  const pickAndAttachProject = useCallback(async (workspaceId: string) => {
    setError(null);
    const response = await window.bentoApi.workspaces.pickAndAttachProject(workspaceId);
    if (!response.ok) {
      setError(response.error.message);
      return null;
    }
    if (!response.data) {
      return null;
    }
    const updated = response.data;
    setWorkspaces((prev) => replaceWorkspace(prev, updated));
    const latestProject = updated.projects[updated.projects.length - 1];
    setSelectedWorkspaceId(updated.id);
    setSelectedProjectId(latestProject?.id ?? null);
    return latestProject ?? null;
  }, []);

  const applyWorkspace = useCallback((workspace: WorkspaceDto) => {
    setWorkspaces((prev) => replaceWorkspace(prev, workspace));
  }, []);

  const reorderWorkspaces = useCallback(async (orderedIds: ReadonlyArray<string>) => {
    setError(null);
    // Otimista: a ordem muda na hora; se gravar falhar, volta ao que está no disco.
    setWorkspaces((prev) => orderedIds.flatMap((id) => prev.filter((item) => item.id === id)));
    const response = await window.bentoApi.workspaces.reorder(orderedIds);
    if (!response.ok) {
      setError(response.error.message);
      void loadWorkspaces();
      return;
    }
    setWorkspaces(response.data);
  }, [loadWorkspaces]);

  const setWorkspaceColor = useCallback(async (workspaceId: string, color: WorkspaceColor | null) => {
    const response = await window.bentoApi.workspaces.setColor(workspaceId, color);
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setWorkspaces((prev) => replaceWorkspace(prev, response.data));
  }, []);

  const removeProject = useCallback(async (workspaceId: string, projectId: string) => {
    setError(null);
    const response = await window.bentoApi.workspaces.removeProject(workspaceId, projectId);
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setWorkspaces((prev) => replaceWorkspace(prev, response.data));
    setSelectedProjectId((current) => (current === projectId ? null : current));
  }, []);

  const deleteWorkspace = useCallback(async (workspaceId: string) => {
    setError(null);
    const response = await window.bentoApi.workspaces.delete(workspaceId);
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setWorkspaces((prev) => {
      const remaining = prev.filter((item) => item.id !== workspaceId);
      setSelectedWorkspaceId((current) =>
        current === workspaceId ? remaining[0]?.id ?? null : current
      );
      return remaining;
    });
    setSelectedProjectId(null);
  }, []);

  return {
    workspaces,
    selectedWorkspaceId,
    selectedProjectId,
    loading,
    error,
    clearError,
    selectWorkspace,
    selectProject,
    createWorkspace,
    pickAndAttachProject,
    applyWorkspace,
    removeProject,
    deleteWorkspace,
    reorderWorkspaces,
    setWorkspaceColor
  };
}
