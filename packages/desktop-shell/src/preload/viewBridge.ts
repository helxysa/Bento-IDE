import { ipcRenderer } from 'electron';
import { TASK_TAB_IPC_CHANNELS as CHANNELS } from '../shared/contracts/task-tabs-ipc';

/** Como a view do Theia aparece na janela: coberta, recuos e cor (só o preload da janela, R7). */
export const viewBridge = {
  hideViews: () => ipcRenderer.invoke(CHANNELS.HIDE_VIEWS),
  captureView: () => ipcRenderer.invoke(CHANNELS.CAPTURE_VIEW),
  setViewCovered: (covered: boolean) => ipcRenderer.invoke(CHANNELS.SET_VIEW_COVERED, { covered }),
  setLeftInset: (widthPx: number) => ipcRenderer.invoke(CHANNELS.SET_LEFT_INSET, { widthPx }),
  setRightInset: (widthPx: number) => ipcRenderer.invoke(CHANNELS.SET_RIGHT_INSET, { widthPx }),
  setAccent: (tabId: string, color: string | null) => ipcRenderer.invoke(CHANNELS.TAB_ACCENT, { tabId, color })
};
