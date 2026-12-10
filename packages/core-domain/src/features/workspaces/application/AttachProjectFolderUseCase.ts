import { err, type IdGenerator, ok, type Result } from '../../../shared';
import { Project } from '../domain/Project';
import { ProjectPath } from '../domain/ProjectPath';
import {
  type DuplicateProjectPathError,
  type InvalidProjectPathError,
  WorkspaceNotFoundError
} from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { toWorkspaceDto, type WorkspaceDto } from './WorkspaceDto';

export interface AttachProjectFolderInput {
  readonly workspaceId: string;
  readonly folderPath: string;
  readonly customName?: string;
}

export type AttachProjectFolderError =
  | WorkspaceNotFoundError
  | InvalidProjectPathError
  | DuplicateProjectPathError;

export class AttachProjectFolderUseCase {
  public constructor(
    private readonly repository: WorkspaceRepository,
    private readonly idGenerator: IdGenerator
  ) {}

  public async execute(
    input: AttachProjectFolderInput
  ): Promise<Result<WorkspaceDto, AttachProjectFolderError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }

    const pathResult = ProjectPath.create(input.folderPath);
    if (!pathResult.ok) {
      return err(pathResult.error);
    }

    const project = Project.create({
      id: this.idGenerator.next(),
      path: pathResult.value,
      ...(input.customName !== undefined ? { name: input.customName } : {})
    });

    const attachResult = workspace.attachProject(project);
    if (!attachResult.ok) {
      return err(attachResult.error);
    }

    await this.repository.save(workspace);
    return ok(toWorkspaceDto(workspace));
  }
}
