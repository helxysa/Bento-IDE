import { err, ok, type Result } from '../../../shared';
import { type Project } from './Project';
import { type Workspace } from './Workspace';
import { ProjectNotFoundError, WorkspaceNotFoundError } from './WorkspaceErrors';
import { type WorkspaceRepository } from './WorkspaceRepository';

export interface WorkspaceProject {
  readonly workspace: Workspace;
  readonly project: Project;
}

/** Acha o workspace e a pasta vinculada dele; um dos dois sumiu = erro do domínio. */
export async function findWorkspaceProject(
  repository: WorkspaceRepository,
  workspaceId: string,
  projectId: string
): Promise<Result<WorkspaceProject, WorkspaceNotFoundError | ProjectNotFoundError>> {
  const workspace = await repository.findById(workspaceId);
  if (!workspace) {
    return err(new WorkspaceNotFoundError(workspaceId));
  }
  const project = workspace.projects.find((item) => item.id === projectId);
  if (!project) {
    return err(new ProjectNotFoundError(projectId));
  }
  return ok({ workspace, project });
}
