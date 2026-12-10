/** Onde fica o quadro (cena do Excalidraw) da Central de Agentes de cada workspace. */
export interface AgentBoardRepository {
  /** Cena serializada do workspace, ou null se ele ainda não tem quadro. */
  load(workspaceId: string): Promise<string | null>;
  save(workspaceId: string, scene: string): Promise<void>;
}
