import { err, ok, type Result } from '../../../shared';
import { ClaudeAccountNotFoundError } from '../domain/ClaudeAccountErrors';
import {
  type ClaudeAccountRepository,
  type WorkspaceAccountBindingRepository
} from '../domain/ClaudeAccountPorts';

export interface SetWorkspaceDefaultAccountInput {
  readonly workspaceId: string;
  readonly accountId: string | null;
}

export class SetWorkspaceDefaultAccountUseCase {
  public constructor(
    private readonly repository: ClaudeAccountRepository,
    private readonly bindingRepository: WorkspaceAccountBindingRepository
  ) {}

  public async execute(
    input: SetWorkspaceDefaultAccountInput
  ): Promise<Result<void, ClaudeAccountNotFoundError>> {
    if (input.accountId !== null) {
      const account = await this.repository.findById(input.accountId);
      if (!account) {
        return err(new ClaudeAccountNotFoundError(input.accountId));
      }
    }

    await this.bindingRepository.setDefaultAccountId(input.workspaceId, input.accountId);
    return ok(undefined);
  }
}
