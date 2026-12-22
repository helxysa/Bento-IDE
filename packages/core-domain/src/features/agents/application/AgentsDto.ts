import { type AgentStatus } from '../domain/AgentStatus';

export interface AgentNodeDto {
  readonly tabId: string;
  readonly tabIndex: number;
  readonly tabTitle: string;
  readonly branchName: string | null;
  readonly isRootTab: boolean;
  readonly title: string;
  readonly status: AgentStatus;
  readonly lastActivityAt: string | null;
}

export interface AgentProjectDto {
  readonly projectId: string;
  readonly projectName: string;
  readonly agents: ReadonlyArray<AgentNodeDto>;
}

export interface AgentWorkspaceDto {
  readonly workspaceId: string;
  readonly workspaceName: string;
  /** Linha de cor do workspace (`WorkspaceColor`); null = sem cor. */
  readonly color: string | null;
  /** Tags de lembrete do workspace (algo pendente). */
  readonly reminders: ReadonlyArray<string>;
  readonly projects: ReadonlyArray<AgentProjectDto>;
}

export interface AgentsOverviewDto {
  readonly generatedAt: string;
  readonly workspaces: ReadonlyArray<AgentWorkspaceDto>;
}
