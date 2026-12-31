import { ipcRenderer } from 'electron';
import { type LeftoverChoice } from '@bento/core-domain';
import { TAB_LEFTOVERS_IPC_CHANNELS } from '../shared/contracts/tab-leftovers-ipc';
import { TASK_TAB_IPC_CHANNELS } from '../shared/contracts/task-tabs-ipc';
import { serversBridge } from './serversBridge';

/** Fechar aba e o aviso do que ela deixou rodando (só o preload da janela, R7). */
export const tabClosingBridge = {
  close: (tabId: string, force?: boolean, leftovers?: LeftoverChoice) => ipcRenderer.invoke(TASK_TAB_IPC_CHANNELS.CLOSE, { tabId, force, leftovers }),
  listLeftovers: (tabId: string) => ipcRenderer.invoke(TAB_LEFTOVERS_IPC_CHANNELS.LIST, { tabId }),
  servers: serversBridge
};
