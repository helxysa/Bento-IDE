/** Para onde a Central de Agentes leva ao clicar: workspace, projeto e a aba exata. */
export interface AgentTarget {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly tabId: string;
}
