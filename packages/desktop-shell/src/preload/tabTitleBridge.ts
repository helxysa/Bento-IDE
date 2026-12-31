import { ipcRenderer } from 'electron';
import { TASK_TAB_IPC_CHANNELS } from '../shared/contracts/task-tabs-ipc';

/** Nome e tag da aba (só o preload da janela, R7). */
export const tabTitleBridge = {
  rename: (tabId: string, title: string, branches?: boolean) => ipcRenderer.invoke(TASK_TAB_IPC_CHANNELS.RENAME, { tabId, title, branches }),
  setTag: (tabId: string, tag: string | null, title?: string) => ipcRenderer.invoke(TASK_TAB_IPC_CHANNELS.SET_TAG, { tabId, tag, title })
};
