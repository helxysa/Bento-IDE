import { err, ok, type Result } from '../../../shared';
import {
  type RepositoryDiscovery,
  type RepositoryDiscoveryGateway
} from '../domain/RepositoryDiscoveryGateway';
import { ProjectNotFoundError, WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';

export interface ListProjectRepositoriesInput {
  readonly workspaceId: string;
  readonly projectId: string;
}

export type ListProjectRepositoriesError = WorkspaceNotFoundError | ProjectNotFoundError;

/** Repositórios Git dentro da pasta vinculada (ex.: backend e frontend numa pasta mãe). */
export class ListProjectRepositoriesUseCase {
  public constructor(
    private readonly repository: WorkspaceRepository,
    private readonly discovery: RepositoryDiscoveryGateway
  ) {}

  public async execute(
    input: ListProjectRepositoriesInput
  ): Promise<Result<RepositoryDiscovery, ListProjectRepositoriesError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }
    const project = workspace.projects.find((item) => item.id === input.projectId);
    if (!project) {
      return err(new ProjectNotFoundError(input.projectId));
    }
    return ok(await this.discovery.discover(project.path.value));
  }
}
