import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { toWorkspaceDto, type WorkspaceDto } from './WorkspaceDto';

export class ListWorkspacesUseCase {
  public constructor(private readonly repository: WorkspaceRepository) {}

  public async execute(): Promise<ReadonlyArray<WorkspaceDto>> {
    const workspaces = await this.repository.findAll();
    return workspaces.map(toWorkspaceDto);
  }
}
