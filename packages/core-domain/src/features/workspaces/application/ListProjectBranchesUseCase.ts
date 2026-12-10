import { err, ok, type Result } from '../../../shared';
import { type BranchInfo, type GitBranchGateway } from '../domain/GitBranchGateway';
import { ProjectNotFoundError, WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';

export interface ListProjectBranchesInput {
  readonly workspaceId: string;
  readonly projectId: string;
}

export interface ProjectBranchesDto {
  readonly branches: ReadonlyArray<BranchInfo>;
  /** Branches principais salvas que ainda existem no repositório. */
  readonly selected: ReadonlyArray<string>;
  /** Branches principais salvas que foram removidas do repositório. */
  readonly missing: ReadonlyArray<string>;
}

export type ListProjectBranchesError = WorkspaceNotFoundError | ProjectNotFoundError;

export class ListProjectBranchesUseCase {
  public constructor(
    private readonly repository: WorkspaceRepository,
    private readonly gitBranches: GitBranchGateway
  ) {}

  public async execute(
    input: ListProjectBranchesInput
  ): Promise<Result<ProjectBranchesDto, ListProjectBranchesError>> {
    const workspace = await this.repository.findById(input.workspaceId);
    if (!workspace) {
      return err(new WorkspaceNotFoundError(input.workspaceId));
    }
    const project = workspace.projects.find((item) => item.id === input.projectId);
    if (!project) {
      return err(new ProjectNotFoundError(input.projectId));
    }

    const branches = await this.gitBranches.listBranches(project.path.value);
    const existing = new Set(branches.map((branch) => branch.name));
    return ok({
      branches,
      selected: project.mainBranches.filter((name) => existing.has(name)),
      missing: project.mainBranches.filter((name) => !existing.has(name))
    });
  }
}
