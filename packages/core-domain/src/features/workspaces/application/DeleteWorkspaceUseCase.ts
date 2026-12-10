import { err, ok, type Result } from '../../../shared';
import { WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';

export interface DeleteWorkspaceInput {
  readonly workspaceId: string;
}

export class DeleteWorkspaceUseCase {
  public constructor(private readonly repository: WorkspaceRepository) {}

  public async execute(
    input: DeleteWorkspaceInput
  ): Promise<Result<void, WorkspaceNotFoundError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }

    await this.repository.delete(input.workspaceId);
    return ok(undefined);
  }
}
