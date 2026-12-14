import { type ProjectResourcesDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const RESOURCES_IPC_CHANNELS = {
  GET: 'bento:resources:get'
} as const;

export interface ResourcesBridgeApi {
  /** Worktrees e containers do projeto da aba; só leitura. */
  get(tabId: string): Promise<IpcResponse<ProjectResourcesDto>>;
}
