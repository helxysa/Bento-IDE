import { err, type IdGenerator, ok, type Result } from '../../../shared';
import {
  DuplicateClaudeAccountLabelError,
  InvalidApiTokenError,
  type InvalidClaudeAccountLabelError
} from '../domain/ClaudeAccountErrors';
import { ClaudeAccountLabel } from '../domain/ClaudeAccountLabel';
import {
  type ClaudeAccountRepository,
  type SecretVaultGateway
} from '../domain/ClaudeAccountPorts';
import { ClaudeAccountProfile } from '../domain/ClaudeAccountProfile';
import { type ClaudeModelId, DEFAULT_CLAUDE_MODEL_ID } from '../domain/ClaudeModelId';
import { type ClaudeAccountDto, toClaudeAccountDto } from './ClaudeAccountDto';

export interface RegisterTokenClaudeAccountInput {
  readonly label: string;
  readonly apiToken: string;
  readonly defaultModel?: ClaudeModelId;
}

export type RegisterTokenClaudeAccountError =
  | InvalidClaudeAccountLabelError
  | DuplicateClaudeAccountLabelError
  | InvalidApiTokenError;

export class RegisterTokenClaudeAccountUseCase {
  public constructor(
    private readonly repository: ClaudeAccountRepository,
    private readonly secretVault: SecretVaultGateway,
    private readonly idGenerator: IdGenerator
  ) {}

  public async execute(
    input: RegisterTokenClaudeAccountInput
  ): Promise<Result<ClaudeAccountDto, RegisterTokenClaudeAccountError>> {
    const labelResult = ClaudeAccountLabel.create(input.label);
    if (!labelResult.ok) {
      return err(labelResult.error);
    }

    const trimmedToken = input.apiToken.trim();
    if (!trimmedToken.startsWith('sk-ant-') || trimmedToken.length < 16) {
      return err(
        new InvalidApiTokenError(
          'Informe um API Token válido da Anthropic (começando com "sk-ant-").'
        )
      );
    }

    const existing = await this.repository.findAll();
    if (existing.some((account) => account.label.equalsIgnoreCase(labelResult.value))) {
      return err(new DuplicateClaudeAccountLabelError(labelResult.value.value));
    }

    const id = this.idGenerator.next();
    const profile = ClaudeAccountProfile.create({
      id,
      label: labelResult.value,
      authKind: 'api_token',
      configDir: null,
      defaultModel: input.defaultModel ?? DEFAULT_CLAUDE_MODEL_ID
    });

    await this.secretVault.storeSecret(id, trimmedToken);
    await this.repository.save(profile);
    return ok(toClaudeAccountDto(profile));
  }
}
