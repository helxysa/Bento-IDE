import { type ProjectSnapshot } from '../domain/Project';
import { type Workspace, type WorkspaceSnapshot } from '../domain/Workspace';

export type ProjectDto = ProjectSnapshot;
export type WorkspaceDto = WorkspaceSnapshot;

export function toWorkspaceDto(workspace: Workspace): WorkspaceDto {
  return workspace.toSnapshot();
}
