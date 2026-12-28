import { ipcRenderer } from 'electron';
import { CLAUDE_TOOLS_IPC_CHANNELS, type ClaudeToolsBridgeApi } from '../shared/contracts/claude-tools-ipc';

export function claudeToolsBridge(): ClaudeToolsBridgeApi {
  return {
    get: (tabId) => ipcRenderer.invoke(CLAUDE_TOOLS_IPC_CHANNELS.GET, { tabId }),
    set: (tabId, kind, name, enabled) => ipcRenderer.invoke(CLAUDE_TOOLS_IPC_CHANNELS.SET, { tabId, kind, name, enabled })
  };
}
