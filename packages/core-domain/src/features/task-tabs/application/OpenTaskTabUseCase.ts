import { err, type IdGenerator, ok, type Result } from '../../../shared';
import { type LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { type EnvironmentGateway, type EnvironmentRepositoryChoice } from '../domain/EnvironmentGateway';
import { TaskTab, type TaskTabCheckout } from '../domain/TaskTab';
import { type InvalidTaskTabTitleError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type ProvisionWorktreeResult, type WorktreeGateway } from '../domain/WorktreeGateway';
import {
  applyLruStatuses,
  slugifyIdentifier,
  type TabActivationResult,
  toTaskTabDto
} from './TaskTabDto';

export interface OpenTaskTabInput {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly projectName: string;
  readonly projectRootPath: string;
  readonly title?: string;
  readonly baseBranch?: string;
  readonly sharedPaths?: ReadonlyArray<string>;
  /** Pasta mãe: repositórios que entram no ambiente, cada um com a branch de origem. */
  readonly repositories?: ReadonlyArray<EnvironmentRepositoryChoice>;
}

interface ProvisionedWorkspace extends ProvisionWorktreeResult {
  readonly checkouts: ReadonlyArray<TaskTabCheckout>;
}

export class OpenTaskTabUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly gateways: {
      readonly worktree: WorktreeGateway;
      readonly terminal: TerminalSessionGateway;
      readonly environment?: EnvironmentGateway;
    },
    private readonly lruPolicy: LruViewSlotPolicy,
    private readonly idGenerator: IdGenerator
  ) {}

  public async execute(
    input: OpenTaskTabInput
  ): Promise<Result<TabActivationResult, InvalidTaskTabTitleError>> {
    const existingTabs = await this.repository.findByProject(input.projectId);
    const nextIndex = this.computeNextIndex(existingTabs);
    const isRootTab = existingTabs.length === 0;
    const rawTitle = input.title ?? `Aba ${nextIndex}`;

    const titleResult = TaskTabTitle.create(rawTitle);
    if (!titleResult.ok) {
      return err(titleResult.error);
    }

    const tabId = this.idGenerator.next();
    const projectSlug = slugifyIdentifier(input.projectName);
    const tabSlug = `${slugifyIdentifier(titleResult.value.value)}-${tabId.slice(0, 6)}`;
    const portOffset = (nextIndex - 1) * 20;
    const tmuxSessionName = `bento_${projectSlug}_${nextIndex}_${tabId.slice(0, 4)}`;

    const provisioned = await this.provisionWorkspace(input, { projectSlug, tabSlug, isRootTab });

    await this.gateways.terminal.ensureSession({
      sessionName: tmuxSessionName,
      workingDirectory: provisioned.workspaceDirectory,
      tabIndex: nextIndex,
      portOffset
    });

    const newTab = TaskTab.create({
      id: tabId,
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      title: titleResult.value,
      index: nextIndex,
      workspaceDirectory: provisioned.workspaceDirectory,
      branchName: provisioned.branchName,
      baseBranch: provisioned.baseBranch ?? null,
      isRootTab,
      tmuxSessionName,
      portOffset,
      checkouts: provisioned.checkouts
    });

    const allTabs = [...existingTabs, newTab];
    const lruDecision = this.lruPolicy.touch(newTab.id);
    applyLruStatuses(allTabs, lruDecision);
    await this.repository.saveMany(allTabs);

    return ok({
      activeTab: toTaskTabDto(newTab),
      tabs: allTabs.map(toTaskTabDto),
      lru: lruDecision
    });
  }

  /** Aba raiz: a própria pasta. Com repositórios: o ambiente. Senão: uma worktree, como sempre. */
  private async provisionWorkspace(
    input: OpenTaskTabInput,
    slugs: { readonly projectSlug: string; readonly tabSlug: string; readonly isRootTab: boolean }
  ): Promise<ProvisionedWorkspace> {
    const repositories = input.repositories ?? [];
    if (!slugs.isRootTab && repositories.length > 0 && this.gateways.environment) {
      const environment = await this.gateways.environment.provision({
        projectRootPath: input.projectRootPath,
        environmentSlug: slugs.tabSlug,
        repositories,
        ...(input.sharedPaths ? { sharedPaths: input.sharedPaths } : {})
      });
      return { workspaceDirectory: environment.environmentDirectory, branchName: null, checkouts: environment.checkouts };
    }
    const single = await this.gateways.worktree.provision({
      projectRootPath: input.projectRootPath,
      ...slugs,
      ...(input.baseBranch ? { baseBranch: input.baseBranch } : {}),
      ...(input.sharedPaths ? { sharedPaths: input.sharedPaths } : {})
    });
    return { ...single, checkouts: [] };
  }

  private computeNextIndex(existingTabs: ReadonlyArray<TaskTab>): number {
    if (existingTabs.length === 0) {
      return 1;
    }
    const maxIndex = Math.max(...existingTabs.map((tab) => tab.index));
    return maxIndex + 1;
  }
}
