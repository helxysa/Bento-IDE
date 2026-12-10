import { err, type IdGenerator, ok, type Result } from '../../../shared';
import {
  DuplicateClaudeAccountLabelError,
  type InvalidClaudeAccountLabelError
} from '../domain/ClaudeAccountErrors';
import { ClaudeAccountLabel } from '../domain/ClaudeAccountLabel';
import {
  type ClaudeAccountRepository,
  type ClaudeLoginGateway
} from '../domain/ClaudeAccountPorts';
import { ClaudeAccountProfile } from '../domain/ClaudeAccountProfile';
import { type ClaudeModelId, DEFAULT_CLAUDE_MODEL_ID } from '../domain/ClaudeModelId';
import { type ClaudeAccountDto, toClaudeAccountDto } from './ClaudeAccountDto';

export interface RegisterOAuthClaudeAccountInput {
  readonly label: string;
  readonly defaultModel?: ClaudeModelId;
}

export type RegisterOAuthClaudeAccountError =
  | InvalidClaudeAccountLabelError
  | DuplicateClaudeAccountLabelError;

export class RegisterOAuthClaudeAccountUseCase {
  public constructor(
    private readonly repository: ClaudeAccountRepository,
    private readonly loginGateway: ClaudeLoginGateway,
    private readonly idGenerator: IdGenerator
  ) {}

  public async execute(
    input: RegisterOAuthClaudeAccountInput
  ): Promise<Result<ClaudeAccountDto, RegisterOAuthClaudeAccountError>> {
    const labelResult = ClaudeAccountLabel.create(input.label);
    if (!labelResult.ok) {
      return err(labelResult.error);
    }

    const existing = await this.repository.findAll();
    if (existing.some((account) => account.label.equalsIgnoreCase(labelResult.value))) {
      return err(new DuplicateClaudeAccountLabelError(labelResult.value.value));
    }

    const id = this.idGenerator.next();
    const configDir = this.loginGateway.resolveAccountConfigDir(id);
    const profile = ClaudeAccountProfile.create({
      id,
      label: labelResult.value,
      authKind: 'oauth_cli',
      configDir,
      defaultModel: input.defaultModel ?? DEFAULT_CLAUDE_MODEL_ID
    });

    await this.repository.save(profile);
    return ok(toClaudeAccountDto(profile));
  }
}
