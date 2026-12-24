import { err, ok, type Result } from '../../../shared';
import { type TaskTab } from '../domain/TaskTab';
import { DirtyTabsBlockRemovalError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type WorktreeGateway } from '../domain/WorktreeGateway';
import { type CloseTaskTabError, type CloseTaskTabUseCase } from './CloseTaskTabUseCase';

export type ReleaseProjectTabsError = DirtyTabsBlockRemovalError | CloseTaskTabError;

/**
 * Antes de remover um workspace ou projeto, fecha as abas dele pelo mesmo caminho do "fechar aba"
 * (tmux, `git worktree remove` e branch `bento/...`), para não sobrar worktree órfã. Se alguma
 * worktree tiver trabalho não commitado, não fecha nenhuma (R20).
 */
export class ReleaseProjectTabsUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly worktrees: WorktreeGateway,
    private readonly closeTab: CloseTaskTabUseCase
  ) {}

  /** Devolve os ids das abas fechadas. */
  public async execute(projectIds: ReadonlyArray<string>): Promise<Result<ReadonlyArray<string>, ReleaseProjectTabsError>> {
    const tabs = (await Promise.all(projectIds.map((id) => this.repository.findByProject(id)))).flat();
    const dirty = await this.dirtyTabs(tabs);
    if (dirty.length > 0) {
      return err(new DirtyTabsBlockRemovalError(dirty.map((tab) => tab.title.value)));
    }
    const closed: string[] = [];
    for (const tab of tabs) {
      // Aba sem worktree própria (pasta do projeto, worktree que já existia): só o tmux sai, a pasta fica.
      const result = await this.closeTab.execute({ tabId: tab.id, force: tab.removableDirectories.length === 0 });
      if (!result.ok) {
        return err(result.error);
      }
      closed.push(tab.id);
    }
    return ok(closed);
  }

  private async dirtyTabs(tabs: ReadonlyArray<TaskTab>): Promise<TaskTab[]> {
    const flags = await Promise.all(tabs.map((tab) => this.isDirty(tab)));
    return tabs.filter((_, index) => flags[index]);
  }

  private async isDirty(tab: TaskTab): Promise<boolean> {
    const flags = await Promise.all(tab.removableDirectories.map((dir) => this.worktrees.hasUncommittedChanges(dir)));
    return flags.some(Boolean);
  }
}
