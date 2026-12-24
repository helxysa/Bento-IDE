import { type ProjectSkillsDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const PROJECT_SKILLS_IPC_CHANNELS = {
  GET: 'bento:project-skills:get',
  INSTALL: 'bento:project-skills:install',
  REMOVE: 'bento:project-skills:remove',
  DECLINE: 'bento:project-skills:decline'
} as const;

/** Skills do Bento no projeto da aba: o main acha a pasta pela aba, a tela nunca manda caminho. */
export interface ProjectSkillsBridgeApi {
  get(tabId: string): Promise<IpcResponse<ProjectSkillsDto>>;
  /** Uma skill do catálogo, ou todas as que faltam (`null`). */
  install(tabId: string, name: string | null): Promise<IpcResponse<ProjectSkillsDto>>;
  remove(tabId: string, name: string): Promise<IpcResponse<ProjectSkillsDto>>;
  /** "Nunca neste projeto". */
  decline(tabId: string): Promise<IpcResponse<ProjectSkillsDto>>;
}
