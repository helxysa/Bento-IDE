import { type AgentsOverviewDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const AGENTS_IPC_CHANNELS = {
  LIST: 'bento:agents:list',
  LOAD_BOARD: 'bento:agents:board:load',
  SAVE_BOARD: 'bento:agents:board:save'
} as const;

export interface AgentsBridgeApi {
  list(): Promise<IpcResponse<AgentsOverviewDto>>;
  /** Quadro (cena do Excalidraw serializada) do workspace; null se ainda não existe. */
  loadBoard(workspaceId: string): Promise<IpcResponse<string | null>>;
  saveBoard(workspaceId: string, scene: string): Promise<IpcResponse<null>>;
}
