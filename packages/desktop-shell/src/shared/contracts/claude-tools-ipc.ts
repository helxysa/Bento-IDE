import { type ClaudeToolKind, type ClaudeToolsDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const CLAUDE_TOOLS_IPC_CHANNELS = {
  GET: 'bento:claude-tools:get',
  SET: 'bento:claude-tools:set'
} as const;

/** Plugins, skills e MCPs que o Claude da aba recebe, com o que o projeto desligou. */
export interface ClaudeToolsBridgeApi {
  get(tabId: string): Promise<IpcResponse<ClaudeToolsDto>>;
  set(tabId: string, kind: ClaudeToolKind, name: string, enabled: boolean): Promise<IpcResponse<ClaudeToolsDto>>;
}
