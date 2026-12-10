import { err, ok, type Result } from '../../../shared';
import { ClaudeAccountNotFoundError } from '../domain/ClaudeAccountErrors';
import {
  type ClaudeAccountRepository,
  type SecretVaultGateway,
  type WorkspaceAccountBindingRepository
} from '../domain/ClaudeAccountPorts';

export interface RemoveClaudeAccountInput {
  readonly accountId: string;
}

export class RemoveClaudeAccountUseCase {
  public constructor(
    private readonly repository: ClaudeAccountRepository,
    private readonly secretVault: SecretVaultGateway,
    private readonly bindingRepository: WorkspaceAccountBindingRepository
  ) {}

  public async execute(
    input: RemoveClaudeAccountInput
  ): Promise<Result<void, ClaudeAccountNotFoundError>> {
    const account = await this.repository.findById(input.accountId);
    if (!account) {
      return err(new ClaudeAccountNotFoundError(input.accountId));
    }

    await this.secretVault.deleteSecret(account.id);
    await this.bindingRepository.clearAccountBindings(account.id);
    await this.repository.delete(account.id);
    return ok(undefined);
  }
}
