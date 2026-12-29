/**
 * Para onde a lateral ou o Quadro levam ao clicar: workspace, projeto e a aba exata.
 * Sem aba, só entra no projeto; sem projeto, entra no primeiro projeto do workspace.
 */
export interface AgentTarget {
  readonly workspaceId: string;
  readonly projectId: string | null;
  readonly tabId: string | null;
  /** `false` = só navegar, sem ligar o CLI (lateral); ausente = abrir o agente com o CLI (Quadro). */
  readonly showCli?: boolean;
}
