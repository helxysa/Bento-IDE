import {
  ClaudeEnvStrategyRegistry,
  type IdGenerator,
  ListClaudeAccountsUseCase,
  RegisterOAuthClaudeAccountUseCase,
  RegisterTokenClaudeAccountUseCase,
  RemoveClaudeAccountUseCase,
  ResolveExecutionCredentialsUseCase,
  SetWorkspaceDefaultAccountUseCase
} from '@bento/core-domain';
import {
  AnthropicApiStrategy,
  ClaudeAccountIpcController,
  ClaudeAccountLoginRunner,
  ClaudeAccountRuntimeService,
  type ClaudeBinaryResolver,
  ElectronSafeStorageVaultAdapter,
  type JsonFileClaudeAccountRepository,
  OAuthClaudeCliStrategy
} from '../features/claude-accounts';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';

export interface ClaudeAccountsWiringDeps {
  readonly claudeRepo: JsonFileClaudeAccountRepository;
  readonly binaryResolver: ClaudeBinaryResolver;
  readonly idGenerator: IdGenerator;
  readonly logger: BentoDiagnosticsLogger;
  readonly vaultPath: string;
  readonly claudeProfilesRoot: string;
}

export interface ClaudeAccountsWiring {
  readonly ipc: ClaudeAccountIpcController;
  readonly runtime: ClaudeAccountRuntimeService;
}

/** Contas do Claude: cofre, login OAuth e execução (CLI ou API) ligados ao repositório. */
export function buildClaudeAccounts(deps: ClaudeAccountsWiringDeps): ClaudeAccountsWiring {
  const { claudeRepo, binaryResolver, idGenerator, logger } = deps;
  const secretVault = new ElectronSafeStorageVaultAdapter(deps.vaultPath);
  const loginRunner = new ClaudeAccountLoginRunner(
    deps.claudeProfilesRoot,
    (binaryName) => binaryResolver.findBinary(binaryName)
  );
  const runtime = new ClaudeAccountRuntimeService({
    resolveCredentials: new ResolveExecutionCredentialsUseCase(
      claudeRepo,
      secretVault,
      ClaudeEnvStrategyRegistry.createDefault()
    ),
    secretVault,
    isOAuthDirAuthenticated: (configDir) => loginRunner.isAccountAuthenticated(configDir),
    strategies: [new OAuthClaudeCliStrategy(binaryResolver), new AnthropicApiStrategy()],
    logger
  });
  const ipc = new ClaudeAccountIpcController({
    repository: claudeRepo,
    listAccounts: new ListClaudeAccountsUseCase(claudeRepo, claudeRepo),
    registerOAuth: new RegisterOAuthClaudeAccountUseCase(claudeRepo, loginRunner, idGenerator),
    registerToken: new RegisterTokenClaudeAccountUseCase(claudeRepo, secretVault, idGenerator),
    setWorkspaceDefault: new SetWorkspaceDefaultAccountUseCase(claudeRepo, claudeRepo),
    removeAccount: new RemoveClaudeAccountUseCase(claudeRepo, secretVault, claudeRepo),
    loginGateway: loginRunner,
    claudeRuntime: runtime,
    logger
  });
  return { ipc, runtime };
}
