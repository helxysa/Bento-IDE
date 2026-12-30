import { contextBridge, ipcRenderer } from 'electron';
import {
  BROWSER_PREVIEW_IPC_CHANNELS,
  type BrowserFrameDto,
  type IdeBrowserBridgeApi
} from '../shared/contracts/browser-preview-ipc';
import { CHANGED_FILES_IPC_CHANNELS, type ChangedFileDto, type IdeChangedFilesBridgeApi } from '../shared/contracts/changed-files-ipc';
import { CLAUDE_PANEL_IPC_CHANNELS, type IdeClaudePanelBridgeApi } from '../shared/contracts/claude-panel-ipc';
import {
  COMMAND_MIRROR_IPC_CHANNELS,
  type CommandHistoryEntryDto,
  type CommandMirrorSessionDto,
  type CommandMirrorStateDto,
  type IdeCommandMirrorBridgeApi
} from '../shared/contracts/command-mirror-ipc';
import { FLUENCY_IPC_CHANNELS, type IdeFluencyBridgeApi } from '../shared/contracts/fluency-ipc';
import { EXPLORER_SCOPE_IPC_CHANNELS, type IdeExplorerBridgeApi } from '../shared/contracts/explorer-scope-ipc';

/**
 * Preload da view do Theia de cada aba: a ponte do navegador da aba (a aba "Navegador"), as pastas do explorador e o aviso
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
  reportWidth: (widthPx) => ipcRenderer.send(CLAUDE_PANEL_IPC_CHANNELS.WIDTH_REPORT, widthPx),
  reportState: (state, message) => ipcRenderer.send(CLAUDE_PANEL_IPC_CHANNELS.STATE_REPORT, { state, message }),
  reportReady: (stage) => ipcRenderer.send(CLAUDE_PANEL_IPC_CHANNELS.READY_REPORT, stage)
};

const bentoChangedFiles: IdeChangedFilesBridgeApi = {
  onChange: (listener) => subscribe<ReadonlyArray<ChangedFileDto>>(CHANGED_FILES_IPC_CHANNELS.CHANGED_EVENT, listener),
  baseContent: async (path) => {
    const response = (await ipcRenderer.invoke(CHANGED_FILES_IPC_CHANNELS.BASE_CONTENT, path)) as { ok: boolean; data?: string | null };
    return response.ok ? (response.data ?? null) : null;
  }
};

const bentoCommandMirror: IdeCommandMirrorBridgeApi = {
  onOpened: (listener) => subscribe<CommandMirrorSessionDto>(COMMAND_MIRROR_IPC_CHANNELS.OPENED_EVENT, listener),
  onClosed: (listener) => subscribe<string>(COMMAND_MIRROR_IPC_CHANNELS.CLOSED_EVENT, listener),
  list: async () => {
    const response = (await ipcRenderer.invoke(COMMAND_MIRROR_IPC_CHANNELS.LIST)) as { ok: boolean; data?: CommandMirrorStateDto | null };
    return response.ok ? (response.data ?? null) : null;
  },
  close: async (sessionName) => {
    await ipcRenderer.invoke(COMMAND_MIRROR_IPC_CHANNELS.CLOSE, sessionName);
  },
  historyList: async () => {
    const response = (await ipcRenderer.invoke(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_LIST)) as { ok: boolean; data?: CommandHistoryEntryDto[] };
    return response.ok ? (response.data ?? []) : [];
  },
  historyOutput: async (entryId) => {
    const response = (await ipcRenderer.invoke(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_OUTPUT, entryId)) as { ok: boolean; data?: string | null };
    return response.ok ? (response.data ?? null) : null;
  },
  onHistoryChanged: (listener) => subscribe<null>(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_EVENT, () => listener()),
  historyRerun: async (entryId) => {
    const response = (await ipcRenderer.invoke(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_RERUN, entryId)) as { ok: boolean; data?: boolean };
    return response.ok && response.data === true;
  },
  historyAutoRestart: async (entryId, on) => {
    const response = (await ipcRenderer.invoke(COMMAND_MIRROR_IPC_CHANNELS.HISTORY_AUTO_RESTART, { entryId, on })) as { ok: boolean; data?: boolean };
    return response.ok && response.data === true;
  }
};

const bentoFluency: IdeFluencyBridgeApi = {
  report: (report) => ipcRenderer.send(FLUENCY_IPC_CHANNELS.REPORT, report)
};

const bentoExplorer: IdeExplorerBridgeApi = {
  scope: () => ipcRenderer.invoke(EXPLORER_SCOPE_IPC_CHANNELS.GET),
  onChange: (listener) => subscribe<null>(EXPLORER_SCOPE_IPC_CHANNELS.CHANGED_EVENT, () => listener())
};

contextBridge.exposeInMainWorld('bentoFluency', bentoFluency);
contextBridge.exposeInMainWorld('bentoExplorer', bentoExplorer);
contextBridge.exposeInMainWorld('bentoBrowser', bentoBrowser);
contextBridge.exposeInMainWorld('bentoCommandMirror', bentoCommandMirror);
contextBridge.exposeInMainWorld('bentoClaudePanel', bentoClaudePanel);
contextBridge.exposeInMainWorld('bentoChangedFiles', bentoChangedFiles);
