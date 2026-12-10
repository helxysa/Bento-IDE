import { err, ok, type Result } from '../../../shared';
import { ProjectNotFoundError, WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { toWorkspaceDto, type WorkspaceDto } from './WorkspaceDto';

export interface SetProjectMainBranchesInput {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly branches: ReadonlyArray<string>;
}

export type SetProjectMainBranchesError = WorkspaceNotFoundError | ProjectNotFoundError;

export class SetProjectMainBranchesUseCase {
  public constructor(private readonly repository: WorkspaceRepository) {}

  public async execute(
    input: SetProjectMainBranchesInput
  ): Promise<Result<WorkspaceDto, SetProjectMainBranchesError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }
    const updated = workspace.updateProjectMainBranches(input.projectId, input.branches);
    if (!updated.ok) {
      return err(updated.error);
    }
    await this.repository.save(workspace);
    return ok(toWorkspaceDto(workspace));
  }
}
