import { type ProjectResourcesDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const RESOURCES_IPC_CHANNELS = {
  GET: 'bento:resources:get',
  LAST_READING: 'bento:resources:last-reading',
  RECLAIM: 'bento:resources:reclaim',
  SET_CONTAINER_RUNNING: 'bento:resources:set-container-running',
  REMOVE_VOLUME: 'bento:resources:remove-volume',
  REMOVE_WORKTREE: 'bento:resources:remove-worktree',
  WATCH: 'bento:resources:watch',
  UNWATCH: 'bento:resources:unwatch',
  CHANGED: 'bento:resources:changed'
} as const;

export interface ResourcesBridgeApi {
  /** Worktrees e containers do projeto da aba. */
  get(tabId: string): Promise<IpcResponse<ProjectResourcesDto>>;
  /** Última leitura guardada do projeto (null se nunca abriu): a tela mostra na hora e atualiza por trás. */
  lastReading(tabId: string): Promise<IpcResponse<ProjectResourcesDto | null>>;
  /** Executa um item de "O que dá para liberar"; o main relê e só executa se o item ainda for proposto. */
  reclaim(tabId: string, itemId: string): Promise<IpcResponse<null>>;
  /** Liga (`docker start`) ou desliga (`docker stop`) o mesmo container do projeto. */
  setContainerRunning(tabId: string, name: string, running: boolean): Promise<IpcResponse<null>>;
  removeVolume(tabId: string, name: string): Promise<IpcResponse<null>>;
  /** `force` só depois de confirmar o aviso de alterações não commitadas (R20). */
  removeWorktree(tabId: string, directory: string, force: boolean): Promise<IpcResponse<null>>;
  /** Escuta o Docker só enquanto a tela está aberta; devolve a função que para. */
  watchChanges(listener: () => void): () => void;
}
