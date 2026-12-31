import { err, ok, type Result } from '../../../shared';
import { type LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { TaskTabNotFoundError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import {
  bringToFront,
  type TabActivationResult,
  toTaskTabDto
} from './TaskTabDto';

export interface SwitchActiveTabInput {
  readonly tabId: string;
}

export class SwitchActiveTabUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly terminalGateway: TerminalSessionGateway,
    private readonly lruPolicy: LruViewSlotPolicy
  ) {}

  public async execute(
    input: SwitchActiveTabInput
  ): Promise<Result<TabActivationResult, TaskTabNotFoundError>> {
    const targetTab = await this.repository.findById(input.tabId);
    if (!targetTab) {
      return err(new TaskTabNotFoundError(input.tabId));
    }

    await this.terminalGateway.ensureSession({
      sessionName: targetTab.tmuxSessionName,
      workingDirectory: targetTab.workspaceDirectory,
      tabIndex: targetTab.index,
      portOffset: targetTab.portOffset
    });

    const { tabs, lru } = await bringToFront(this.repository, this.lruPolicy, targetTab);
    const updatedTarget = tabs.find((tab) => tab.id === targetTab.id) ?? targetTab;

    return ok({
      activeTab: toTaskTabDto(updatedTarget),
      tabs: tabs.map(toTaskTabDto),
      lru
    });
  }
}
