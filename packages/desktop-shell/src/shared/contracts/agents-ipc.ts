import { type AgentsOverviewDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const AGENTS_IPC_CHANNELS = {
  LIST: 'bento:agents:list',
  LOAD_BOARD: 'bento:agents:board:load',
  SAVE_BOARD: 'bento:agents:board:save',
  FLOW_ADDED: 'bento:agents:board:flow-added'
} as const;

/** Fluxo que a ferramenta `draw_flow_on_board` acabou de gravar no quadro do workspace. */
export interface BoardFlowAddedDto {
  readonly workspaceId: string;
  readonly elements: ReadonlyArray<unknown>;
  readonly files: Readonly<Record<string, unknown>>;
}

export interface AgentsBridgeApi {
  list(): Promise<IpcResponse<AgentsOverviewDto>>;
  /** Quadro (cena do Excalidraw serializada) do workspace; null se ainda não existe. */
  loadBoard(workspaceId: string): Promise<IpcResponse<string | null>>;
  saveBoard(workspaceId: string, scene: string): Promise<IpcResponse<null>>;
  onFlowAdded(listener: (flow: BoardFlowAddedDto) => void): () => void;
}
