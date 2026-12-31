import os from 'node:os';
import path from 'node:path';
import {
  type ClaudeSessionReader,
  type ClaudeToolsDeps,
  type ClaudeToolsTab,
  GetClaudeToolsUseCase,
  PrepareClaudeToolsUseCase,
  ReopenOutdatedClaudesUseCase,
  SetClaudeToolUseCase
} from '@bento/core-domain';
import { type JsonFileClaudeAccountRepository } from '../features/claude-accounts';
import {
  AccountToolsProjectionAdapter,
  ClaudeToolsInventoryAdapter,
  ClaudeToolsIpcController,
  ClaudeToolsSweeper,
  JsonFileToolChoicesRepository,
  JsonFileToolStampsRepository
} from '../features/claude-tools';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';
import { type ClaudeTerminalLauncher, type ClaudeTerminalLauncherDeps, type JsonFileTaskTabRepository, projectRootOf, type SessionTerminals } from '../features/task-tabs';
import { resolveEnvOrConfigFile } from './bentoPaths';
import { accountOfTab } from './buildClaudeAccounts';
import { systemSessions } from './systemSessions';

export interface ClaudeToolsWiringDeps {
  readonly claudeRepo: JsonFileClaudeAccountRepository;
  readonly taskTabRepo: JsonFileTaskTabRepository;
  readonly terminalGateway: Pick<SessionTerminals, 'respawn'>;
  readonly logger?: Pick<BentoDiagnosticsLogger, 'info' | 'error'>;
  readonly blocksCompetingBrowsers?: () => Promise<boolean>;
}

export interface ClaudeToolsLifecycle {
  register(): void;
  start(): void;
  stop(): void;
}

export interface ClaudeToolsWiring {
  /** O que o launcher usa para levar as extensões ao abrir e para reabrir no mesmo painel. */
  readonly launcherDeps: Pick<ClaudeTerminalLauncherDeps, 'tools' | 'respawn'>;
  /** O reabrir sozinho precisa do launcher, que nasce depois. */
  lifecycle(launcher: ClaudeTerminalLauncher): ClaudeToolsLifecycle;
  /** Os `--mcp-config` das abas, para sair com elas. */
  readonly tabFiles: Pick<JsonFileToolStampsRepository, 'removeTab' | 'pruneExcept'>;
}

/** Plugins, skills e MCPs da pessoa e do projeto em todas as abas, contas e worktrees (R81). */
export function buildClaudeTools(deps: ClaudeToolsWiringDeps): ClaudeToolsWiring {
  const accounts = resolveEnvOrConfigFile('BENTO_CLAUDE_ACCOUNTS_DIR', 'claude-accounts');
  // Bento aberto de dentro de um terminal de conta herda o CLAUDE_CONFIG_DIR dela: não é a pasta da pessoa.
  const inherited = process.env['CLAUDE_CONFIG_DIR']?.trim();
  const own = inherited && !inherited.startsWith(accounts) ? inherited : null;
  const userDir = own ?? path.join(os.homedir(), '.claude');
  const stamps = new JsonFileToolStampsRepository(resolveEnvOrConfigFile('BENTO_CLAUDE_TOOLS_DIR', 'claude-tools'));
  const useCaseDeps: ClaudeToolsDeps = {
    inventory: new ClaudeToolsInventoryAdapter({
      userDir,
      userJson: own ? path.join(own, '.claude.json') : path.join(os.homedir(), '.claude.json'),
      accountDirs: async () => (await deps.claudeRepo.findAll()).flatMap((account) => (account.configDir ? [account.configDir] : [])),
      projectOf: projectRootOf
    }),
    projection: new AccountToolsProjectionAdapter(accounts),
    choices: new JsonFileToolChoicesRepository(resolveEnvOrConfigFile('BENTO_CLAUDE_TOOL_CHOICES_PATH', 'claude-tools.json')),
    stamps
  };
  const sessions = systemSessions.claudeSessions;
  const findTab = async (tabId: string): Promise<ClaudeToolsTab | null> => (await deps.taskTabRepo.findById(tabId)) ?? null;
  const activeConfigDir = async (tabId: string): Promise<string | null> => (await accountOfTab(deps, tabId))?.configDir ?? null;
  const ipc = new ClaudeToolsIpcController({
    get: new GetClaudeToolsUseCase({
      ...useCaseDeps,
      sessions,
      findTab,
      activeConfigDir,
      blocksCompetingBrowsers: deps.blocksCompetingBrowsers,
      onDenialIgnored: (tabId) => deps.logger?.info({ scope: 'claude-tools', event: 'claude.denial_ignored', message: 'O Playwright do projeto subiu mesmo com o bloqueio ligado.', details: { tabId } })
    }),
    set: new SetClaudeToolUseCase({ ...useCaseDeps, findTab })
  });
  const prepare = new PrepareClaudeToolsUseCase(useCaseDeps);
  return {
    tabFiles: stamps,
    launcherDeps: {
      tools: {
        prepare: (tab, configDir) => prepare.execute(tab.tabId, { workspaceDirectory: tab.workspaceDirectory, configDir }),
        launched: (tabId, fingerprint) => stamps.write(tabId, fingerprint)
      },
      respawn: (request) => deps.terminalGateway.respawn(request)
    },
    lifecycle: (launcher) => {
      const sweeper = reopenSweeper(deps, useCaseDeps, sessions, launcher);
      return { register: () => ipc.register(), start: () => sweeper.start(), stop: () => sweeper.stop() };
    }
  };
}

function reopenSweeper(deps: ClaudeToolsWiringDeps, useCaseDeps: ClaudeToolsDeps, sessions: ClaudeSessionReader, launcher: ClaudeTerminalLauncher): ClaudeToolsSweeper {
  const reopen = new ReopenOutdatedClaudesUseCase({
    ...useCaseDeps,
    sessions,
    listTabs: () => deps.taskTabRepo.findAll(),
    reopen: async (tab, configDir) => {
      const full = await deps.taskTabRepo.findById(tab.id);
      if (full) {
        await launcher.reopenInPlace(
          { tabId: full.id, tmuxSessionName: full.tmuxSessionName, workspaceDirectory: full.workspaceDirectory, index: full.index, portOffset: full.portOffset },
          configDir
        );
        deps.logger?.info({ scope: 'claude', event: 'tools.reopened', message: 'Claude parado reaberto com as extensões novas.' });
      }
    },
    onFailure: () => deps.logger?.error({ scope: 'claude', event: 'tools.reopen_failed', message: 'Não foi possível reabrir o Claude de uma aba.' }),
    nowSec: () => Math.floor(Date.now() / 1000)
  });
  return new ClaudeToolsSweeper(() => reopen.execute());
}
