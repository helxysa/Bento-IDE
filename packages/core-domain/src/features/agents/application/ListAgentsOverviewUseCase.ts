import { type TaskTab, type TaskTabRepository } from '../../task-tabs';
import { type Workspace, type WorkspaceRepository } from '../../workspaces';
import { type AgentSessionProbe } from '../domain/AgentSessionProbe';
import { type AgentProbe, deriveAgentStatus, parseAgentTitle } from '../domain/AgentStatus';
import { type AgentNodeDto, type AgentsOverviewDto, type AgentWorkspaceDto } from './AgentsDto';

const NO_SESSION: AgentProbe = {
  sessionExists: false,
  claudeRunning: false,
  paneTitle: '',
  lastActivityEpochSec: 0
};

export class ListAgentsOverviewUseCase {
  public constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly tabs: TaskTabRepository,
    private readonly probe: AgentSessionProbe,
    private readonly now: () => Date = () => new Date()
  ) {}

  public async execute(): Promise<AgentsOverviewDto> {
    const now = this.now();
    const all = await this.workspaces.findAll();
    const tabsByProject = await this.loadTabs(all);
    const names = [...tabsByProject.values()].flat().map((tab) => tab.tmuxSessionName);
    const probes = await this.probe.probeAll(names);
    const toNode = (tab: TaskTab): AgentNodeDto =>
      this.toNode(tab, probes.get(tab.tmuxSessionName) ?? NO_SESSION);

    return {
      generatedAt: now.toISOString(),
      workspaces: all.map(
        (workspace): AgentWorkspaceDto => ({
          workspaceId: workspace.id,
          workspaceName: workspace.name.value,
          color: workspace.color,
          reminders: workspace.reminders,
          projects: workspace.projects.map((project) => ({
            projectId: project.id,
            projectName: project.name,
            agents: (tabsByProject.get(project.id) ?? []).map(toNode)
          }))
        })
      )
    };
  }

  private async loadTabs(
    all: ReadonlyArray<Workspace>
  ): Promise<Map<string, ReadonlyArray<TaskTab>>> {
    const result = new Map<string, ReadonlyArray<TaskTab>>();
    for (const project of all.flatMap((workspace) => workspace.projects)) {
      const tabs = await this.tabs.findByProject(project.id);
      result.set(
        project.id,
        [...tabs].sort((left, right) => left.index - right.index)
      );
    }
    return result;
  }

  private toNode(tab: TaskTab, probe: AgentProbe): AgentNodeDto {
    const status = deriveAgentStatus(probe);
    return {
      tabId: tab.id,
      tabIndex: tab.index,
      tabTitle: tab.title.value,
      branchName: tab.branchName,
      isRootTab: tab.isRootTab,
      title: tab.title.value,
      ...(tab.tag ? { tag: tab.tag } : {}),
      // O título do pane de um Claude que já saiu é velho; só vale com ele rodando.
      conversation: status === 'active' ? parseAgentTitle(probe.paneTitle) : null,
      status,
      lastActivityAt:
        probe.lastActivityEpochSec > 0
          ? new Date(probe.lastActivityEpochSec * 1000).toISOString()
          : null
    };
  }
}
