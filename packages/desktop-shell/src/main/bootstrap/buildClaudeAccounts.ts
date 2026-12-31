import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import {
  ClaudeEnvStrategyRegistry,
  type IdGenerator,
  ListClaudeAccountsUseCase,
  RegisterOAuthClaudeAccountUseCase,
  RegisterTokenClaudeAccountUseCase,
  RemoveClaudeAccountUseCase,
  ResolveExecutionCredentialsUseCase,
  SetWorkspaceDefaultAccountUseCase,
  type TaskTabRepository
} from '@bento/core-domain';
import {
  AnthropicApiStrategy,
  ClaudeAccountIpcController,
  ClaudeAccountLoginRunner,
  ClaudeAccountRuntimeService,
  type ClaudeBinaryResolver,
  createClaudeExec,
  ElectronSafeStorageVaultAdapter,
  type JsonFileClaudeAccountRepository,
  OAuthClaudeCliStrategy
} from '../features/claude-accounts';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';
import { type MemorySource } from '../features/task-tabs';
import { systemProcessTrees } from './systemBrowser';
import { systemArgumentLimit, systemLoginTerminal, systemPrograms } from './systemPrograms';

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

/** Conta com que o Claude da aba abre: a do workspace dela. */
export async function accountOfTab(deps: { readonly taskTabRepo: TaskTabRepository; readonly claudeRepo: JsonFileClaudeAccountRepository }, tabId: string) {
  const tab = await deps.taskTabRepo.findById(tabId);
  if (!tab) {
    throw new Error('Aba não encontrada.');
  }
  return deps.claudeRepo.getActiveAccountSummary(tab.workspaceId);
}

/** Contas do Claude: cofre, login OAuth e execução (CLI ou API) ligados ao repositório. */
export function buildClaudeAccounts(deps: ClaudeAccountsWiringDeps): ClaudeAccountsWiring {
  const { claudeRepo, binaryResolver, idGenerator, logger } = deps;
  const secretVault = new ElectronSafeStorageVaultAdapter(deps.vaultPath, () => app.whenReady());
  const loginRunner = new ClaudeAccountLoginRunner(deps.claudeProfilesRoot, {
    findBinary: (binaryName) => binaryResolver.findBinary(binaryName),
    terminal: systemLoginTerminal,
    env: process.env
  });
  const execClaude = createClaudeExec({ programs: systemPrograms, processes: systemProcessTrees, maxPromptBytes: systemArgumentLimit });
  const runtime = new ClaudeAccountRuntimeService({
    resolveCredentials: new ResolveExecutionCredentialsUseCase(
      claudeRepo,
      secretVault,
      ClaudeEnvStrategyRegistry.createDefault()
    ),
    secretVault,
    isOAuthDirAuthenticated: (configDir) => loginRunner.isAccountAuthenticated(configDir),
    strategies: [new OAuthClaudeCliStrategy(binaryResolver, execClaude), new AnthropicApiStrategy()],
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

/** De onde vem a memória antiga: cada conta de login do Bento e a pasta padrão `~/.claude` (só leitura). */
export async function claudeMemorySources(claudeRepo: JsonFileClaudeAccountRepository): Promise<MemorySource[]> {
  const accounts = (await claudeRepo.findAll()).flatMap((account) =>
    account.configDir ? [{ label: account.label.value, configDir: account.configDir }] : []
  );
  const defaultDir = process.env['CLAUDE_CONFIG_DIR']?.trim() || path.join(os.homedir(), '.claude');
  return [...accounts, { label: 'Claude padrão', configDir: defaultDir }];
}
