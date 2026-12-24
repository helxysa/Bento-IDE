import { err, ok, type Result } from '../../../shared';
import { type LruViewSlotPolicy } from '../domain/LruViewSlotPolicy';
import { TaskTabNotFoundError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';
import {
  applyLruStatuses,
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

    const projectTabs = await this.repository.findByProject(targetTab.projectId);
    const lruDecision = this.lruPolicy.touch(targetTab.id, targetTab.workspaceId);
    applyLruStatuses(projectTabs, lruDecision);
    await this.repository.saveMany(projectTabs);

    const updatedTarget =
      projectTabs.find((tab) => tab.id === targetTab.id) ?? targetTab;

    return ok({
      activeTab: toTaskTabDto(updatedTarget),
      tabs: projectTabs.map(toTaskTabDto),
      lru: lruDecision
    });
  }
}
