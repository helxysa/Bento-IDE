import {
  type ClaudeAccountRepository,
  type WorkspaceAccountBindingRepository
} from '../domain/ClaudeAccountPorts';
import {
  type ClaudeAccountsOverviewDto,
  toClaudeAccountDto
} from './ClaudeAccountDto';

export class ListClaudeAccountsUseCase {
  public constructor(
    private readonly repository: ClaudeAccountRepository,
    private readonly bindingRepository: WorkspaceAccountBindingRepository
  ) {}

  public async execute(): Promise<ClaudeAccountsOverviewDto> {
    const [accounts, workspaceDefaults] = await Promise.all([
      this.repository.findAll(),
      this.bindingRepository.getAllBindings()
    ]);

    return {
      accounts: accounts.map(toClaudeAccountDto),
      workspaceDefaults
    };
  }
}
