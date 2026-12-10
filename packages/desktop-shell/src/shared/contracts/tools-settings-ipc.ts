import { type ToolsSettingsDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const TOOLS_SETTINGS_IPC_CHANNELS = {
  GET: 'bento:tools-settings:get',
  SET: 'bento:tools-settings:set'
} as const;

export interface ToolsSettingsBridgeApi {
  get(): Promise<IpcResponse<ToolsSettingsDto>>;
  /** Grava só os campos enviados e devolve a configuração inteira. */
  set(patch: Partial<ToolsSettingsDto>): Promise<IpcResponse<ToolsSettingsDto>>;
}
