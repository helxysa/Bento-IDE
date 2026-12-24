import { type AgentsOverviewDto, type BoardDigest } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const AGENTS_IPC_CHANNELS = {
  LIST: 'bento:agents:list',
  LOAD_BOARD: 'bento:agents:board:load',
  SAVE_BOARD: 'bento:agents:board:save',
  FLOW_ADDED: 'bento:agents:board:flow-added',
  BOARD_DIGEST: 'bento:agents:board:digest'
} as const;

/** O que as ferramentas do Quadro acabaram de gravar: itens novos ou apagados. */
export interface BoardFlowAddedDto {
  readonly workspaceId: string;
  readonly elements: ReadonlyArray<unknown>;
  readonly files: Readonly<Record<string, unknown>>;
  readonly removedIds?: ReadonlyArray<string>;
}

export interface AgentsBridgeApi {
  list(): Promise<IpcResponse<AgentsOverviewDto>>;
  /** Quadro (cena do Excalidraw serializada) do workspace; null se ainda não existe. */
  loadBoard(workspaceId: string): Promise<IpcResponse<string | null>>;
  saveBoard(workspaceId: string, scene: string): Promise<IpcResponse<null>>;
  /** Quadro só em texto; com filtro, só os itens que contêm o texto (tags de lembrete). */
  boardDigest(workspaceId: string, filter?: string): Promise<IpcResponse<BoardDigest>>;
  onFlowAdded(listener: (flow: BoardFlowAddedDto) => void): () => void;
}
