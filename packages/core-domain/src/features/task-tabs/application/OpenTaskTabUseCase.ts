import { err, type IdGenerator, ok, type Result } from '../../../shared';
import { type LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { TaskTab } from '../domain/TaskTab';
import { type InvalidTaskTabTitleError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type WorktreeGateway } from '../domain/WorktreeGateway';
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
}

export class OpenTaskTabUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly gateways: {
      readonly worktree: WorktreeGateway;
      readonly terminal: TerminalSessionGateway;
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

    const provisioned = await this.gateways.worktree.provision({
      projectRootPath: input.projectRootPath,
      projectSlug,
      tabSlug,
      isRootTab,
      ...(input.baseBranch ? { baseBranch: input.baseBranch } : {}),
      ...(input.sharedPaths ? { sharedPaths: input.sharedPaths } : {})
    });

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
      portOffset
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

  private computeNextIndex(existingTabs: ReadonlyArray<TaskTab>): number {
    if (existingTabs.length === 0) {
      return 1;
    }
    const maxIndex = Math.max(...existingTabs.map((tab) => tab.index));
    return maxIndex + 1;
  }
}
