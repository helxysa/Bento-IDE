import fs from 'node:fs/promises';
import path from 'node:path';
import { type ToolsSettingsDto } from '@bento/core-domain';
import { COMMAND_MIRROR_IPC_CHANNELS } from '../../shared/contracts/command-mirror-ipc';
import { readSecrets, scrubSecrets } from '../features/browser-flows';
import { ClaudeTaskOutputs, CommandHistory, CommandMirror, CommandMirrorIpcController, installShellHistoryHooks, MIRROR_TERMINAL_SCRIPT, pruneMirrorFiles, ShellCommandSpool, shellHistoryPaths } from '../features/command-mirror';
import { resolveEnvOrConfigFile } from './bentoPaths';
import { buildSessionRestore } from './buildSessionRestore';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';
import { type JsonFileTaskTabRepository, type LruWebContentsViewPool, type SessionSnapshots, type TmuxCliSessionAdapter } from '../features/task-tabs';

export interface CommandMirrorWiringDeps {
  readonly terminalGateway: TmuxCliSessionAdapter;
  readonly tmuxSocketPath: string;
  readonly taskTabRepo: JsonFileTaskTabRepository;
  readonly viewPool: LruWebContentsViewPool;
  readonly settings: () => Promise<ToolsSettingsDto>;
  readonly logger?: Pick<BentoDiagnosticsLogger, 'info' | 'error'>;
}

/**
 * Espelho dos comandos do Claude: arquivos de espelho e o roteiro do terminal ficam ao lado do
 * socket do tmux (pasta 0700 em XDG_RUNTIME_DIR, que some ao desligar o PC).
 */
export function buildCommandMirror(deps: CommandMirrorWiringDeps): {
  readonly mirror: CommandMirror;
  readonly ipc: CommandMirrorIpcController;
  readonly history: CommandHistory;
  /** Fotos das telas para depois de reiniciar o computador (R65). */
  readonly snapshots: SessionSnapshots;
} {
  const history = buildCommandHistory(deps);
  const runtimeDir = path.dirname(deps.tmuxSocketPath);
  const scriptPath = path.join(runtimeDir, 'command-terminal.sh');
  const directory = path.join(runtimeDir, 'commands');
  const recorded = (tabId: string): void => deps.viewPool.sendToTab(tabId, COMMAND_MIRROR_IPC_CHANNELS.HISTORY_EVENT, null);
  const mirror = new CommandMirror({
    settings: deps.settings,
    tabOf: (tabId) => deps.taskTabRepo.findById(tabId),
    outputs: new ClaudeTaskOutputs(),
    terminals: deps.terminalGateway,
    directory,
    scriptPath,
    opened: (tabId, session) => deps.viewPool.sendToTab(tabId, COMMAND_MIRROR_IPC_CHANNELS.OPENED_EVENT, session),
    closed: (tabId, sessionName) => deps.viewPool.sendToTab(tabId, COMMAND_MIRROR_IPC_CHANNELS.CLOSED_EVENT, sessionName),
    history,
    recorded
  });
  startShellHistory(deps, history, recorded);
  const { snapshots, rerun } = buildSessionRestore({ ...deps, mirror, history, recorded });
  void prepare(runtimeDir, scriptPath, () => pruneMirrorFiles(directory, deps.terminalGateway));
  const ipc = new CommandMirrorIpcController({
    mirror,
    tabIdForWebContents: (id) => deps.viewPool.tabIdForWebContents(id),
    socketPath: deps.tmuxSocketPath,
    history,
    rerunner: rerun
  });
  return { mirror, ipc, history, snapshots };
}

/**
 * Histórico de comandos de cada aba em `<config do Bento>/command-history` (0700/0600), com os
 * segredos da aba trocados. Na abertura, sai o histórico de abas que já não existem.
 */
function buildCommandHistory(deps: CommandMirrorWiringDeps): CommandHistory {
  const history = new CommandHistory({
    root: resolveEnvOrConfigFile('BENTO_COMMAND_HISTORY_DIR', 'command-history'),
    scrub: async (tabId, text) => {
      const tab = await deps.taskTabRepo.findById(tabId);
      return tab ? scrubSecrets(text, await readSecrets(tab.workspaceDirectory)) : text;
    }
  });
  void deps.taskTabRepo
    .findAll()
    .then((tabs) => history.pruneExcept(new Set(tabs.map((tab) => tab.id))))
    .catch(() => undefined);
  return history;
}

/**
 * Comandos digitados no terminal comum da aba (R71): os hooks vão antes de a restauração abrir
 * terminais, e a fila que eles escrevem vira histórico da aba (dona pela sessão tmux).
 */
function startShellHistory(deps: CommandMirrorWiringDeps, history: CommandHistory, recorded: (tabId: string) => void): void {
  const paths = shellHistoryPaths(path.dirname(deps.tmuxSocketPath));
  if (!installShellHistoryHooks(paths)) {
    deps.logger?.error({ scope: 'command-mirror', event: 'shell_history.install_failed', message: 'Hooks do terminal comum não gravados: o terminal abre sem gravar comandos' });
    return;
  }
  const tabOfSession = async (sessionName: string): Promise<string | null> =>
    (await deps.taskTabRepo.findAll()).find((tab) => tab.tmuxSessionName === sessionName)?.id ?? null;
  new ShellCommandSpool({ directory: paths.spoolDir, history, tabOfSession, recorded }).start();
}

async function prepare(runtimeDir: string, scriptPath: string, prune: () => Promise<void>): Promise<void> {
  try {
    await fs.mkdir(runtimeDir, { recursive: true, mode: 0o700 });
    await fs.writeFile(scriptPath, MIRROR_TERMINAL_SCRIPT, { mode: 0o700 });
    await prune();
  } catch {
    // Sem a pasta, o espelho só não abre terminais; o Claude segue normal.
  }
}
