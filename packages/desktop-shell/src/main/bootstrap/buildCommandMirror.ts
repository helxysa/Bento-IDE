import fs from 'node:fs/promises';
import path from 'node:path';
import { type ToolsSettingsDto } from '@bento/core-domain';
import { COMMAND_MIRROR_IPC_CHANNELS } from '../../shared/contracts/command-mirror-ipc';
import { ClaudeTaskOutputs, CommandMirror, CommandMirrorIpcController, MIRROR_TERMINAL_SCRIPT } from '../features/command-mirror';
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
} {
  const runtimeDir = path.dirname(deps.tmuxSocketPath);
  const scriptPath = path.join(runtimeDir, 'command-terminal.sh');
  const mirror = new CommandMirror({
    settings: deps.settings,
    tabOf: (tabId) => deps.taskTabRepo.findById(tabId),
    outputs: new ClaudeTaskOutputs(),
    terminals: deps.terminalGateway,
    directory: path.join(runtimeDir, 'commands'),
    scriptPath,
    opened: (tabId, session) => deps.viewPool.sendToTab(tabId, COMMAND_MIRROR_IPC_CHANNELS.OPENED_EVENT, session)
  });
  void prepare(runtimeDir, scriptPath, mirror);
  const ipc = new CommandMirrorIpcController({
    mirror,
    tabIdForWebContents: (id) => deps.viewPool.tabIdForWebContents(id),
    socketPath: deps.tmuxSocketPath
  });
  return { mirror, ipc };
}

async function prepare(runtimeDir: string, scriptPath: string, mirror: CommandMirror): Promise<void> {
  try {
    await fs.mkdir(runtimeDir, { recursive: true, mode: 0o700 });
    await fs.writeFile(scriptPath, MIRROR_TERMINAL_SCRIPT, { mode: 0o700 });
    await mirror.prune();
  } catch {
    // Sem a pasta, o espelho só não abre terminais; o Claude segue normal.
  }
}
