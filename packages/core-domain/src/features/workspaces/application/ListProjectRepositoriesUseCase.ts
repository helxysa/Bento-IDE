import { err, ok, type Result } from '../../../shared';
import {
  type RepositoryDiscovery,
  type RepositoryDiscoveryGateway
} from '../domain/RepositoryDiscoveryGateway';
import { type ProjectNotFoundError, type WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { findWorkspaceProject } from '../domain/findWorkspaceProject';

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
    const found = await findWorkspaceProject(this.repository, input.workspaceId, input.projectId);
    if (!found.ok) {
      return err(found.error);
    }
    return ok(await this.discovery.discover(found.value.project.path.value));
  }
}
