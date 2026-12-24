import path from 'node:path';
import { shellHistoryPaths } from '../features/command-mirror';
import { resolveDefaultTmuxSocketPath, TmuxCliSessionAdapter } from '../features/task-tabs';

/** Gateway do tmux do Bento; o terminal comum de cada aba abre com o hook que grava os comandos (R71). */
export function createTerminalGateway(): TmuxCliSessionAdapter {
  const socketPath = resolveDefaultTmuxSocketPath();
  return new TmuxCliSessionAdapter(socketPath, undefined, undefined, shellHistoryPaths(path.dirname(socketPath)));
}
