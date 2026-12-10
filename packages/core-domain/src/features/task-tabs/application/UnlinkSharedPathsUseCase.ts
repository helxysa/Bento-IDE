import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type WorktreeGateway } from '../domain/WorktreeGateway';

export interface UnlinkSharedPathsInput {
  readonly projectId: string;
  readonly projectRootPath: string;
  readonly paths: ReadonlyArray<string>;
}

export interface UnlinkSharedPathsOutput {
  readonly removedLinks: number;
}

/** Tira de todas as worktrees do projeto as pastas que deixaram de ser compartilhadas. */
export class UnlinkSharedPathsUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly worktreeGateway: WorktreeGateway
  ) {}

  public async execute(input: UnlinkSharedPathsInput): Promise<UnlinkSharedPathsOutput> {
    if (input.paths.length === 0) {
      return { removedLinks: 0 };
    }
    const tabs = await this.repository.findByProject(input.projectId);
    const directories = tabs.filter((tab) => !tab.isRootTab).map((tab) => tab.workspaceDirectory);
    const removedLinks = await this.worktreeGateway.unlinkSharedPaths(
      input.projectRootPath,
      directories,
      input.paths
    );
    return { removedLinks };
  }
}
