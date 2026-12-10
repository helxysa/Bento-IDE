import { err, ok, type Result } from '../../../shared';
import { ProjectNotFoundError, WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { toWorkspaceDto, type WorkspaceDto } from './WorkspaceDto';

export interface SetProjectSharedPathsInput {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly paths: ReadonlyArray<string>;
}

export type SetProjectSharedPathsError = WorkspaceNotFoundError | ProjectNotFoundError;

export class SetProjectSharedPathsUseCase {
  public constructor(private readonly repository: WorkspaceRepository) {}

  public async execute(
    input: SetProjectSharedPathsInput
  ): Promise<Result<WorkspaceDto, SetProjectSharedPathsError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }
    const updated = workspace.updateProjectSharedPaths(input.projectId, input.paths);
    if (!updated.ok) {
      return err(updated.error);
    }
    await this.repository.save(workspace);
    return ok(toWorkspaceDto(workspace));
  }
}
