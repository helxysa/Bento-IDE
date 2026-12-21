/**
 * Para onde a Central de Agentes leva ao clicar: workspace, projeto e a aba exata.
 * Sem aba, só entra no projeto; sem projeto, entra no primeiro projeto do workspace.
 */
export interface AgentTarget {
  readonly workspaceId: string;
  readonly projectId: string | null;
  readonly tabId: string | null;
}
