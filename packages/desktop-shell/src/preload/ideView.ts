import { contextBridge, ipcRenderer } from 'electron';
import {
  BROWSER_PREVIEW_IPC_CHANNELS,
  type BrowserFrameDto,
  type IdeBrowserBridgeApi
} from '../shared/contracts/browser-preview-ipc';
import { CHANGED_FILES_IPC_CHANNELS, type ChangedFileDto, type IdeChangedFilesBridgeApi } from '../shared/contracts/changed-files-ipc';
import { CLAUDE_PANEL_IPC_CHANNELS, type IdeClaudePanelBridgeApi } from '../shared/contracts/claude-panel-ipc';

/**
 * Preload da view do Theia de cada aba: a ponte do navegador da aba (a aba "Navegador") e o aviso
 * da largura real do painel do Claude CLI (só um número; a aba vem do remetente, no main) e a lista
 * de arquivos alterados na sessão (só caminhos).
 */
const CHANNELS = BROWSER_PREVIEW_IPC_CHANNELS;

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: unknown, payload: T) => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

const bentoBrowser: IdeBrowserBridgeApi = {
  start: () => ipcRenderer.invoke(CHANNELS.START),
  stop: () => ipcRenderer.invoke(CHANNELS.STOP),
  state: () => ipcRenderer.invoke(CHANNELS.STATE),
  watch: (size) => ipcRenderer.invoke(CHANNELS.WATCH, size),
  unwatch: () => ipcRenderer.invoke(CHANNELS.UNWATCH),
  navigate: (url) => ipcRenderer.invoke(CHANNELS.NAVIGATE, { url }),
  onFrame: (listener) => subscribe<BrowserFrameDto>(CHANNELS.FRAME_EVENT, listener),
  onState: (listener) => subscribe(CHANNELS.STATE_EVENT, listener)
};

const bentoClaudePanel: IdeClaudePanelBridgeApi = {
  reportWidth: (widthPx) => ipcRenderer.send(CLAUDE_PANEL_IPC_CHANNELS.WIDTH_REPORT, widthPx)
};

const bentoChangedFiles: IdeChangedFilesBridgeApi = {
  onChange: (listener) => subscribe<ReadonlyArray<ChangedFileDto>>(CHANGED_FILES_IPC_CHANNELS.CHANGED_EVENT, listener),
  baseContent: async (path) => {
    const response = (await ipcRenderer.invoke(CHANGED_FILES_IPC_CHANNELS.BASE_CONTENT, path)) as { ok: boolean; data?: string | null };
    return response.ok ? (response.data ?? null) : null;
  }
};

contextBridge.exposeInMainWorld('bentoBrowser', bentoBrowser);
contextBridge.exposeInMainWorld('bentoClaudePanel', bentoClaudePanel);
contextBridge.exposeInMainWorld('bentoChangedFiles', bentoChangedFiles);
