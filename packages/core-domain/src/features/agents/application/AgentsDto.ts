import { type AgentStatus } from '../domain/AgentStatus';

export interface AgentNodeDto {
  readonly tabId: string;
  readonly tabIndex: number;
  readonly tabTitle: string;
  readonly branchName: string | null;
  readonly isRootTab: boolean;
  /** O nome da aba (o mesmo da barra de abas; renomear lá muda aqui). */
  readonly title: string;
  /** Título da conversa que o Claude deu, só com ele rodando (vai na dica do bloco). */
  readonly conversation: string | null;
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
