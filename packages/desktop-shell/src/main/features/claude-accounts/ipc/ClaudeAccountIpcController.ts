import { z } from 'zod';
import {
  type ClaudeLoginGateway,
  type ListClaudeAccountsUseCase,
  type RegisterOAuthClaudeAccountUseCase,
  type RegisterTokenClaudeAccountUseCase,
  type RemoveClaudeAccountUseCase,
  type SetWorkspaceDefaultAccountUseCase
} from '@bento/core-domain';
import {
  CLAUDE_ACCOUNT_IPC_CHANNELS,
  type ClaudeAccountsListResponse
} from '../../../../shared/contracts/claude-accounts-ipc';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { type BentoDiagnosticsLogger } from '../../diagnostics';
import { type ClaudeAccountRuntimeService } from '../infrastructure/ClaudeAccountRuntimeService';
import { type JsonFileClaudeAccountRepository } from '../infrastructure/JsonFileClaudeAccountRepository';
import { fromDomainResult, registerIpcHandler } from '../../../shared/ipcRespond';

const UNEXPECTED_MESSAGE = 'Erro inesperado ao gerenciar contas Claude.';

const modelSchema = z.string().min(1);
const registerOAuthSchema = z.object({
  label: z.string(),
  defaultModel: modelSchema.optional()
});
const registerTokenSchema = z.object({
  label: z.string(),
  apiToken: z.string(),
  defaultModel: modelSchema.optional()
});
const setDefaultSchema = z.object({
  workspaceId: z.string().min(1),
  accountId: z.string().min(1).nullable()
});
const activeSessionSchema = z.object({
  workspaceId: z.string().min(1),
  accountId: z.string().min(1).nullable(),
  model: modelSchema
});
const accountIdSchema = z.object({ accountId: z.string().min(1) });
const listModelsSchema = z.object({ accountId: z.string().min(1).nullable() });
const getUsageSchema = z.object({
  accountId: z.string().min(1).nullable(),
  workspaceDirectory: z.string().min(1)
});

export interface ClaudeAccountIpcControllerDeps {
  readonly repository: JsonFileClaudeAccountRepository;
  readonly listAccounts: ListClaudeAccountsUseCase;
  readonly registerOAuth: RegisterOAuthClaudeAccountUseCase;
  readonly registerToken: RegisterTokenClaudeAccountUseCase;
  readonly setWorkspaceDefault: SetWorkspaceDefaultAccountUseCase;
  readonly removeAccount: RemoveClaudeAccountUseCase;
  readonly loginGateway: ClaudeLoginGateway;
  readonly claudeRuntime: ClaudeAccountRuntimeService;
  readonly logger?: Pick<BentoDiagnosticsLogger, 'error'>;
}

export class ClaudeAccountIpcController {
  public constructor(private readonly deps: ClaudeAccountIpcControllerDeps) {}

  public register(): void {
    this.registerAccountHandlers();
    this.registerSessionHandlers();
  }

  private registerAccountHandlers(): void {
    this.registerHandler<ClaudeAccountsListResponse>(
      CLAUDE_ACCOUNT_IPC_CHANNELS.LIST,
      async () => {
        const overview = await this.deps.listAccounts.execute();
        const connectedAccountIds = await this.deps.claudeRuntime.resolveConnectedAccountIds(
          overview.accounts
        );
        return { ok: true, data: { ...overview, connectedAccountIds } };
      }
    );

    this.registerHandler(CLAUDE_ACCOUNT_IPC_CHANNELS.REGISTER_OAUTH, async (payload) => {
      const parsed = registerOAuthSchema.parse(payload);
      return fromDomainResult(
        await this.deps.registerOAuth.execute({
          label: parsed.label,
          ...(parsed.defaultModel !== undefined ? { defaultModel: parsed.defaultModel } : {})
        })
      );
    });

    this.registerHandler(CLAUDE_ACCOUNT_IPC_CHANNELS.REGISTER_TOKEN, async (payload) => {
      const parsed = registerTokenSchema.parse(payload);
      return fromDomainResult(
        await this.deps.registerToken.execute({
          label: parsed.label,
          apiToken: parsed.apiToken,
          ...(parsed.defaultModel !== undefined ? { defaultModel: parsed.defaultModel } : {})
        })
      );
    });

    this.registerHandler(
      CLAUDE_ACCOUNT_IPC_CHANNELS.SET_WORKSPACE_DEFAULT,
      async (payload) => {
        const parsed = setDefaultSchema.parse(payload);
        return fromDomainResult(await this.deps.setWorkspaceDefault.execute(parsed));
      }
    );

  }

  private registerSessionHandlers(): void {
    this.registerHandler(
      CLAUDE_ACCOUNT_IPC_CHANNELS.SET_ACTIVE_SESSION,
      async (payload) => {
        const parsed = activeSessionSchema.parse(payload);
        await this.deps.repository.saveActiveSession(parsed);
        return { ok: true, data: undefined };
      }
    );

    this.registerHandler(CLAUDE_ACCOUNT_IPC_CHANNELS.LAUNCH_LOGIN, async (payload) => {
      const parsed = accountIdSchema.parse(payload);
      const account = await this.deps.repository.findById(parsed.accountId);
      if (!account || !account.configDir) {
        return {
          ok: false,
          error: {
            code: 'CLAUDE_ACCOUNT_NOT_FOUND',
            message: 'Conta OAuth não encontrada para iniciar login.'
          }
        };
      }
      const loginResult = await this.deps.loginGateway.launchInteractiveLogin(
        account.configDir
      );
      return { ok: true, data: loginResult };
    });

    this.registerHandler(CLAUDE_ACCOUNT_IPC_CHANNELS.REMOVE, async (payload) => {
      const parsed = accountIdSchema.parse(payload);
      return fromDomainResult(await this.deps.removeAccount.execute(parsed));
    });

    this.registerHandler(CLAUDE_ACCOUNT_IPC_CHANNELS.LIST_MODELS, async (payload) => {
      const parsed = listModelsSchema.parse(payload);
      const models = await this.deps.claudeRuntime.listAvailableModels(parsed.accountId);
      return { ok: true, data: models };
    });

    this.registerHandler(CLAUDE_ACCOUNT_IPC_CHANNELS.GET_USAGE, async (payload) => {
      const parsed = getUsageSchema.parse(payload);
      return this.deps.claudeRuntime.getAccountUsage(parsed.accountId, parsed.workspaceDirectory);
    });
  }

  private registerHandler<T>(channel: string, handler: (payload: unknown) => Promise<IpcResponse<T>>): void {
    registerIpcHandler(channel, handler, {
      fallbackMessage: UNEXPECTED_MESSAGE,
      onError: (message, error) => this.deps.logger?.error({ scope: 'claude-accounts-ipc', event: channel, message, error })
    });
  }
}
