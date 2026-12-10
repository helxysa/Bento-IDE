import {
  type ClaudeAccountDto,
  type ClaudeAccountsOverviewDto,
  type ClaudeLoginResult,
  type ClaudeModelId,
  type ClaudeModelOption
} from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const CLAUDE_ACCOUNT_IPC_CHANNELS = {
  LIST: 'bento:claude-accounts:list',
  REGISTER_OAUTH: 'bento:claude-accounts:register-oauth',
  REGISTER_TOKEN: 'bento:claude-accounts:register-token',
  SET_WORKSPACE_DEFAULT: 'bento:claude-accounts:set-workspace-default',
  SET_ACTIVE_SESSION: 'bento:claude-accounts:set-active-session',
  LAUNCH_LOGIN: 'bento:claude-accounts:launch-login',
  REMOVE: 'bento:claude-accounts:remove',
  LIST_MODELS: 'bento:claude-accounts:list-models',
  GET_USAGE: 'bento:claude-accounts:get-usage'
} as const;

export interface ActiveClaudeSessionSelection {
  readonly workspaceId: string;
  readonly accountId: string | null;
  readonly model: ClaudeModelId;
}

export interface ClaudeAccountsListResponse extends ClaudeAccountsOverviewDto {
  readonly connectedAccountIds: ReadonlyArray<string>;
}

export interface ClaudeAccountsBridgeApi {
  list(): Promise<IpcResponse<ClaudeAccountsListResponse>>;
  registerOAuth(
    label: string,
    defaultModel?: ClaudeModelId
  ): Promise<IpcResponse<ClaudeAccountDto>>;
  registerToken(
    label: string,
    apiToken: string,
    defaultModel?: ClaudeModelId
  ): Promise<IpcResponse<ClaudeAccountDto>>;
  setWorkspaceDefault(
    workspaceId: string,
    accountId: string | null
  ): Promise<IpcResponse<void>>;
  setActiveSession(
    selection: ActiveClaudeSessionSelection
  ): Promise<IpcResponse<void>>;
  launchLogin(accountId: string): Promise<IpcResponse<ClaudeLoginResult>>;
  remove(accountId: string): Promise<IpcResponse<void>>;
  listModels(accountId: string | null): Promise<IpcResponse<ReadonlyArray<ClaudeModelOption>>>;
  getUsage(accountId: string | null, workspaceDirectory: string): Promise<IpcResponse<string>>;
}
