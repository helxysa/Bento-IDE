import fs from 'node:fs/promises';
import path from 'node:path';
import { type ToolsSettingsDto } from '@bento/core-domain';
import { COMMAND_MIRROR_IPC_CHANNELS } from '../../shared/contracts/command-mirror-ipc';
import { readSecrets, scrubSecrets } from '../features/browser-flows';
import { ClaudeTaskOutputs, CommandHistory, CommandMirror, CommandMirrorIpcController, MIRROR_TERMINAL_SCRIPT, pruneMirrorFiles } from '../features/command-mirror';
import { resolveEnvOrConfigFile } from './bentoPaths';
import { type JsonFileTaskTabRepository, type LruWebContentsViewPool, type TmuxCliSessionAdapter } from '../features/task-tabs';

export interface CommandMirrorWiringDeps {
  readonly terminalGateway: TmuxCliSessionAdapter;
  readonly tmuxSocketPath: string;
  readonly taskTabRepo: JsonFileTaskTabRepository;
  readonly viewPool: LruWebContentsViewPool;
  readonly settings: () => Promise<ToolsSettingsDto>;
}

/**
 * Espelho dos comandos do Claude: arquivos de espelho e o roteiro do terminal ficam ao lado do
 * socket do tmux (pasta 0700 em XDG_RUNTIME_DIR, que some ao desligar o PC).
 */
export function buildCommandMirror(deps: CommandMirrorWiringDeps): {
  readonly mirror: CommandMirror;
  readonly ipc: CommandMirrorIpcController;
  readonly history: CommandHistory;
} {
  const history = buildCommandHistory(deps);
  const runtimeDir = path.dirname(deps.tmuxSocketPath);
  const scriptPath = path.join(runtimeDir, 'command-terminal.sh');
  const directory = path.join(runtimeDir, 'commands');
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
    recorded: (tabId) => deps.viewPool.sendToTab(tabId, COMMAND_MIRROR_IPC_CHANNELS.HISTORY_EVENT, null)
  });
  void prepare(runtimeDir, scriptPath, () => pruneMirrorFiles(directory, deps.terminalGateway));
  const ipc = new CommandMirrorIpcController({
    mirror,
    tabIdForWebContents: (id) => deps.viewPool.tabIdForWebContents(id),
    socketPath: deps.tmuxSocketPath,
    history
  });
  return { mirror, ipc, history };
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

async function prepare(runtimeDir: string, scriptPath: string, prune: () => Promise<void>): Promise<void> {
  try {
    await fs.mkdir(runtimeDir, { recursive: true, mode: 0o700 });
    await fs.writeFile(scriptPath, MIRROR_TERMINAL_SCRIPT, { mode: 0o700 });
    await prune();
  } catch {
    // Sem a pasta, o espelho só não abre terminais; o Claude segue normal.
  }
}
