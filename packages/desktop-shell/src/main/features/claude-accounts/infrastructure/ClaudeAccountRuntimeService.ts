import {
  CLAUDE_MODELS,
  type ClaudeAccountDto,
  type ClaudeAuthKind,
  type ClaudeEffortLevel,
  type ClaudeModelId,
  type ClaudeModelOption,
  type ResolveExecutionCredentialsUseCase,
  type SecretVaultGateway
} from '@bento/core-domain';
import { type BentoDiagnosticsLogger } from '../../diagnostics';
import {
  fetchAnthropicModels,
  formatAccountUsageSummary
} from './AnthropicModelsClient';
import {
  type ClaudeConversationMessage,
  type ClaudeExecutionContext,
  type ClaudeExecutionStrategy
} from './ClaudeExecutionStrategy';

export interface ClaudeRuntimePromptRequest {
  readonly accountId: string | null;
  readonly model: ClaudeModelId;
  readonly workingDirectory: string;
  readonly prompt: string;
  readonly systemPrompt?: string;
  readonly effort?: ClaudeEffortLevel;
  readonly mentions: ReadonlyArray<string>;
  readonly history: ReadonlyArray<ClaudeConversationMessage>;
  readonly onActivity?: ClaudeExecutionContext['onActivity'];
}

export interface ClaudeRuntimePromptResponse {
  readonly reply: string;
  readonly model: ClaudeModelId;
  readonly accountLabel: string;
}

export type ClaudeRuntimeResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };

export interface ClaudeAccountRuntimeDeps {
  readonly resolveCredentials: ResolveExecutionCredentialsUseCase;
  readonly secretVault: SecretVaultGateway;
  readonly isOAuthDirAuthenticated: (configDir: string) => Promise<boolean>;
  readonly strategies: ReadonlyArray<ClaudeExecutionStrategy>;
  readonly logger?: Pick<BentoDiagnosticsLogger, 'info' | 'warn' | 'error'>;
}

export class ClaudeAccountRuntimeService {
  private readonly strategies = new Map<ClaudeAuthKind, ClaudeExecutionStrategy>();

  public constructor(private readonly deps: ClaudeAccountRuntimeDeps) {
    for (const strategy of deps.strategies) {
      this.strategies.set(strategy.authKind, strategy);
    }
  }

  public async executePrompt(
    request: ClaudeRuntimePromptRequest
  ): Promise<ClaudeRuntimeResult<ClaudeRuntimePromptResponse>> {
    if (!request.accountId) {
      this.deps.logger?.warn({
        scope: 'claude-runtime',
        event: 'claude.no_account_selected',
        message: 'Tentativa de execução sem conta Claude selecionada.',
        details: { workingDirectory: request.workingDirectory, model: request.model }
      });
      return {
        ok: false,
        error: {
          code: 'NO_CLAUDE_ACCOUNT_SELECTED',
          message:
            'Nenhuma conta Claude selecionada. Abra Configurações (⚙) → Contas Claude para cadastrar e conectar uma conta.'
        }
      };
    }

    const credentialsResult = await this.deps.resolveCredentials.execute({
      accountId: request.accountId,
      modelOverride: request.model,
      baseEnv: process.env
    });
    if (!credentialsResult.ok) {
      this.deps.logger?.error({
        scope: 'claude-runtime',
        event: 'claude.credentials.failed',
        message: credentialsResult.error.message,
        details: {
          accountId: request.accountId,
          code: credentialsResult.error.code,
          workingDirectory: request.workingDirectory
        }
      });
      return {
        ok: false,
        error: {
          code: credentialsResult.error.code,
          message: credentialsResult.error.message
        }
      };
    }

    const strategy = this.strategies.get(credentialsResult.value.account.authKind);
    if (!strategy) {
      this.deps.logger?.error({
        scope: 'claude-runtime',
        event: 'claude.strategy.unsupported',
        message: `Tipo de conta não suportado: ${credentialsResult.value.account.authKind}`
      });
      return {
        ok: false,
        error: {
          code: 'UNSUPPORTED_AUTH_KIND',
          message: 'Tipo de conta Claude não suportado para execução.'
        }
      };
    }

    return this.runWithStrategy(strategy, credentialsResult.value, request);
  }

  private async runWithStrategy(
    strategy: ClaudeExecutionStrategy,
    credentials: Parameters<ClaudeExecutionStrategy['execute']>[0]['credentials'],
    request: ClaudeRuntimePromptRequest
  ): Promise<ClaudeRuntimeResult<ClaudeRuntimePromptResponse>> {
    const startedAt = Date.now();
    try {
      const reply = await strategy.execute({
        credentials,
        workingDirectory: request.workingDirectory,
        prompt: request.prompt,
        ...(request.systemPrompt !== undefined ? { systemPrompt: request.systemPrompt } : {}),
        ...(request.effort ? { effort: request.effort } : {}),
        mentions: request.mentions,
        history: request.history,
        ...(request.onActivity ? { onActivity: request.onActivity } : {})
      });
      this.deps.logger?.info({
        scope: 'claude-runtime',
        event: 'claude.execute.succeeded',
        message: `Execução concluída em ${Date.now() - startedAt}ms.`,
        details: {
          accountLabel: credentials.account.label,
          authKind: credentials.account.authKind,
          model: credentials.model,
          workingDirectory: request.workingDirectory
        }
      });
      return {
        ok: true,
        data: { reply, model: credentials.model, accountLabel: credentials.account.label }
      };
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erro inesperado ao executar o Claude.';
      this.deps.logger?.error({
        scope: 'claude-runtime',
        event: 'claude.execute.failed',
        message,
        details: {
          accountLabel: credentials.account.label,
          authKind: credentials.account.authKind,
          model: credentials.model,
          workingDirectory: request.workingDirectory,
          durationMs: Date.now() - startedAt
        },
        error
      });
      return {
        ok: false,
        error: { code: 'CLAUDE_EXECUTION_ERROR', message }
      };
    }
  }

  public async isAccountConnected(account: ClaudeAccountDto): Promise<boolean> {
    if (account.authKind === 'oauth_cli') {
      return account.configDir
        ? this.deps.isOAuthDirAuthenticated(account.configDir)
        : false;
    }
    return (await this.deps.secretVault.readSecret(account.id)) !== null;
  }

  public async resolveConnectedAccountIds(
    accounts: ReadonlyArray<ClaudeAccountDto>
  ): Promise<ReadonlyArray<string>> {
    const connected: string[] = [];
    for (const account of accounts) {
      if (await this.isAccountConnected(account)) {
        connected.push(account.id);
      }
    }
    return connected;
  }

  public async listAvailableModels(
    accountId: string | null
  ): Promise<ReadonlyArray<ClaudeModelOption>> {
    if (!accountId) {
      return CLAUDE_MODELS;
    }
    const credentialsResult = await this.deps.resolveCredentials.execute({
      accountId,
      baseEnv: process.env
    });
    if (!credentialsResult.ok) {
      return CLAUDE_MODELS;
    }
    return fetchAnthropicModels(credentialsResult.value);
  }

  public async getAccountUsage(
    accountId: string | null,
    workingDirectory: string
  ): Promise<ClaudeRuntimeResult<string>> {
    if (!accountId) {
      return {
        ok: false,
        error: {
          code: 'NO_CLAUDE_ACCOUNT_SELECTED',
          message: 'Selecione uma conta Claude para consultar o uso (/usage).'
        }
      };
    }
    const credentialsResult = await this.deps.resolveCredentials.execute({
      accountId,
      baseEnv: process.env
    });
    if (!credentialsResult.ok) {
      return {
        ok: false,
        error: {
          code: credentialsResult.error.code,
          message: credentialsResult.error.message
        }
      };
    }

    const summary = await formatAccountUsageSummary(credentialsResult.value, workingDirectory);
    return { ok: true, data: summary };
  }
}
