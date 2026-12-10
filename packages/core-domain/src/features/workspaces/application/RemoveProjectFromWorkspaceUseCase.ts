import { err, ok, type Result } from '../../../shared';
import {
  type ProjectNotFoundError,
  WorkspaceNotFoundError
} from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { toWorkspaceDto, type WorkspaceDto } from './WorkspaceDto';

export interface RemoveProjectFromWorkspaceInput {
  readonly workspaceId: string;
  readonly projectId: string;
}

export type RemoveProjectFromWorkspaceError =
  | WorkspaceNotFoundError
  | ProjectNotFoundError;

export class RemoveProjectFromWorkspaceUseCase {
  public constructor(private readonly repository: WorkspaceRepository) {}

  public async execute(
    input: RemoveProjectFromWorkspaceInput
  ): Promise<Result<WorkspaceDto, RemoveProjectFromWorkspaceError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }

    const removeResult = workspace.removeProject(input.projectId);
    if (!removeResult.ok) {
      return err(removeResult.error);
    }

    await this.repository.save(workspace);
    return ok(toWorkspaceDto(workspace));
  }
}
