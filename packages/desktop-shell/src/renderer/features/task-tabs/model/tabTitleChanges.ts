import { type TaskTabDto } from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/ipc-response';
import { type TaskTabsBridgeApi } from '../../../../shared/contracts/task-tabs-ipc';
import { namedTab } from '../../../shared/ui';

type TitleApi = Pick<TaskTabsBridgeApi, 'rename' | 'setTag'>;

/** `feat: x` digitado vira tag e nome, numa gravação só. */
export function saveTabName(api: TitleApi, tabId: string, typed: string): Promise<IpcResponse<TaskTabDto>> {
  const named = namedTab(typed);
  return named.tag ? api.setTag(tabId, named.tag, named.title) : api.rename(tabId, typed);
}

/**
 * "Renomear tarefa": a tag digitada é gravada antes, para ir no nome da branch; só `feat:` apenas
 * marca a aba. Devolve a primeira falha, ou a última resposta.
 */
export async function saveTaskName(api: TitleApi, tabId: string, typed: string): Promise<IpcResponse<TaskTabDto>> {
  const named = namedTab(typed);
  if (!named.tag) {
    return api.rename(tabId, typed, true);
  }
  const tagged = await api.setTag(tabId, named.tag);
  return tagged.ok && named.title ? api.rename(tabId, named.title, true) : tagged;
}
