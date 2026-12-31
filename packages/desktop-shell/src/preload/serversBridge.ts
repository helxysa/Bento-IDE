import { ipcRenderer } from 'electron';
import { type LeftoverChoice, type ServersRequest } from '@bento/core-domain';
import { TAB_LEFTOVERS_IPC_CHANNELS as CHANNELS } from '../shared/contracts/tab-leftovers-ipc';

/** Painel de servidores à direita (só o preload da janela, R7). */
export const serversBridge = {
  list: (request: ServersRequest) => ipcRenderer.invoke(CHANNELS.SERVERS, request),
  stop: (choice: LeftoverChoice) => ipcRenderer.invoke(CHANNELS.STOP, choice),
  start: (id: string) => ipcRenderer.invoke(CHANNELS.START, { id }),
  restart: (id: string, choice: LeftoverChoice) => ipcRenderer.invoke(CHANNELS.RESTART, { id, ...choice }),
  forget: (id: string) => ipcRenderer.invoke(CHANNELS.FORGET, { id })
};
