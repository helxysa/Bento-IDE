import { err, ok, type Result } from '../../../shared';
import { type LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { sessionsOfTab } from '../domain/TabSessions';
import {
  DirtyWorktreeOnCloseError,
  TaskTabNotFoundError
} from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import { type WorktreeGateway } from '../domain/WorktreeGateway';
import { applyLruStatuses, type TaskTabDto, toTaskTabDto } from './TaskTabDto';

export interface CloseTaskTabInput {
  readonly tabId: string;
  readonly force?: boolean;
}

export interface CloseTaskTabOutput {
  readonly closedTabId: string;
  readonly nextActiveTabId: string | null;
  readonly remainingTabs: ReadonlyArray<TaskTabDto>;
  readonly mountedTabIds: ReadonlyArray<string>;
}

export type CloseTaskTabError = TaskTabNotFoundError | DirtyWorktreeOnCloseError;

export class CloseTaskTabUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly worktreeGateway: WorktreeGateway,
    private readonly terminalGateway: TerminalSessionGateway,
    private readonly lruPolicy: LruViewSlotPolicy
  ) {}

  public async execute(
    input: CloseTaskTabInput
  ): Promise<Result<CloseTaskTabOutput, CloseTaskTabError>> {
    const targetTab = await this.repository.findById(input.tabId);
    if (!targetTab) {
      return err(new TaskTabNotFoundError(input.tabId));
    }

    if (!input.force) {
      const isDirty = await this.worktreeGateway.hasUncommittedChanges(
        targetTab.workspaceDirectory
      );
      if (isDirty) {
        return err(
          new DirtyWorktreeOnCloseError(targetTab.id, targetTab.workspaceDirectory)
        );
      }
    }

    for (const session of sessionsOfTab(targetTab.tmuxSessionName)) {
      await this.terminalGateway.killSession(session);
    }
    if (!targetTab.isRootTab && targetTab.branchName !== null) {
      await this.worktreeGateway.remove(
        targetTab.workspaceDirectory,
        targetTab.branchName
      );
    }

    await this.repository.delete(targetTab.id);
    const mountedAfterRemove = this.lruPolicy.remove(targetTab.id);
    const remainingTabs = await this.repository.findByProject(targetTab.projectId);
    const nextTab = remainingTabs[remainingTabs.length - 1] ?? null;

    if (nextTab) {
      const decision = this.lruPolicy.touch(nextTab.id);
      applyLruStatuses(remainingTabs, decision);
      await this.repository.saveMany(remainingTabs);
      return ok({
        closedTabId: targetTab.id,
        nextActiveTabId: nextTab.id,
        remainingTabs: remainingTabs.map(toTaskTabDto),
        mountedTabIds: decision.mountedTabIds
      });
    }

    return ok({
      closedTabId: targetTab.id,
      nextActiveTabId: null,
      remainingTabs: [],
      mountedTabIds: mountedAfterRemove
    });
  }
}
