import { err, ok, type Result } from '../../../shared';
import {
  ClaudeAccountNotFoundError,
  type SecretNotFoundError
} from '../domain/ClaudeAccountErrors';
import {
  type ClaudeAccountRepository,
  type SecretVaultGateway
} from '../domain/ClaudeAccountPorts';
import {
  type ClaudeEnvStrategyRegistry,
  type IsolatedExecutionEnv
} from '../domain/ClaudeEnvIsolationStrategy';
import { type ClaudeModelId } from '../domain/ClaudeModelId';
import { type ClaudeAccountDto, toClaudeAccountDto } from './ClaudeAccountDto';

export interface ResolveExecutionCredentialsInput {
  readonly accountId: string;
  readonly modelOverride?: ClaudeModelId;
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
}

export interface ResolvedExecutionCredentials {
  readonly account: ClaudeAccountDto;
  readonly model: ClaudeModelId;
  readonly executionEnv: IsolatedExecutionEnv;
}

export type ResolveExecutionCredentialsError =
  | ClaudeAccountNotFoundError
  | SecretNotFoundError;

export class ResolveExecutionCredentialsUseCase {
  public constructor(
    private readonly repository: ClaudeAccountRepository,
    private readonly secretVault: SecretVaultGateway,
    private readonly strategyRegistry: ClaudeEnvStrategyRegistry
  ) {}

  public async execute(
    input: ResolveExecutionCredentialsInput
  ): Promise<Result<ResolvedExecutionCredentials, ResolveExecutionCredentialsError>> {
    const account = await this.repository.findById(input.accountId);
    if (!account) {
      return err(new ClaudeAccountNotFoundError(input.accountId));
    }

    const strategy = this.strategyRegistry.resolve(account.authKind);
    const envResult = await strategy.buildEnv(account, input.baseEnv, this.secretVault);
    if (!envResult.ok) {
      return err(envResult.error);
    }

    return ok({
      account: toClaudeAccountDto(account),
      model: input.modelOverride ?? account.defaultModel,
      executionEnv: envResult.value
    });
  }
}
