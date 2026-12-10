import { err, type IdGenerator, ok, type Result } from '../../../shared';
import { Workspace } from '../domain/Workspace';
import {
  DuplicateWorkspaceNameError,
  type InvalidWorkspaceNameError
} from '../domain/WorkspaceErrors';
import { WorkspaceName } from '../domain/WorkspaceName';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { toWorkspaceDto, type WorkspaceDto } from './WorkspaceDto';

export interface CreateWorkspaceInput {
  readonly name: string;
}

export type CreateWorkspaceError =
  | InvalidWorkspaceNameError
  | DuplicateWorkspaceNameError;

export class CreateWorkspaceUseCase {
  public constructor(
    private readonly repository: WorkspaceRepository,
    private readonly idGenerator: IdGenerator
  ) {}

  public async execute(
    input: CreateWorkspaceInput
  ): Promise<Result<WorkspaceDto, CreateWorkspaceError>> {
    const nameResult = WorkspaceName.create(input.name);
    if (!nameResult.ok) {
      return err(nameResult.error);
    }

    const existingWorkspaces = await this.repository.findAll();
    const hasDuplicate = existingWorkspaces.some((workspace) =>
      workspace.name.equalsIgnoreCase(nameResult.value)
    );
    if (hasDuplicate) {
      return err(new DuplicateWorkspaceNameError(nameResult.value.value));
    }

    const workspace = Workspace.create({
      id: this.idGenerator.next(),
      name: nameResult.value
    });

    await this.repository.save(workspace);
    return ok(toWorkspaceDto(workspace));
  }
}
