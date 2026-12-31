import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { _electron as electron, type ElectronApplication } from '@playwright/test';
import { sessionAddressOf } from '../../packages/desktop-shell/src/main/features/session-service/infrastructure/sessionAddress';
import { SessionServiceClient } from '../../packages/desktop-shell/src/main/features/session-service/infrastructure/SessionServiceClient';
import { locateGit } from '../../packages/desktop-shell/src/main/platform/gitBinary';
import { removeTree } from '../../packages/desktop-shell/src/main/shared/heldFiles';
import { fakeProgram } from '../support/fakeProgram';

const run = promisify(execFile);
const onWindows = process.platform === 'win32';
const MAIN_ENTRY = path.resolve(__dirname, '../../packages/desktop-shell/out/main/index.js');

/** Arquivo só da pessoa. No Windows quem protege é a pasta dela (R15), e o modo diz só que dá para gravar. */
export const PRIVATE_FILE_MODE = onWindows ? 0o666 : 0o600;

/** Pasta de um teste só. `realpath`: a temporária do Windows pode vir com o nome encurtado (`RUNNER~1`). */
export async function testFolder(): Promise<string> {
  return fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'bento-e2e-')));
}

export async function git(cwd: string, ...args: string[]): Promise<void> {
  await run(locateGit(process.platform, process.env), ['-C', cwd, '-c', 'user.email=dev@bento.local', '-c', 'user.name=Bento Dev', ...args]);
}

/** Repositório novo com tudo o que já está na pasta. */
export async function initRepo(folder: string): Promise<void> {
  await git(folder, 'init', '-b', 'main');
  await git(folder, 'add', '.');
  await git(folder, 'commit', '-m', 'init');
}

const claudeLog = (root: string): string => path.join(root, 'claude.log');

/** Como o Claude da aba foi aberto: pasta da conta e argumentos, um por linha. */
export const claudeLaunches = (root: string): Promise<string> => fs.readFile(claudeLog(root), 'utf-8').catch(() => '');

/** Programa parado no lugar do Claude Code: os testes conferem como ele abre, não o que ele responde. */
async function idleClaude(root: string): Promise<string> {
  const folder = path.join(root, 'bin');
  const file = path.join(folder, 'claude');
  const log = JSON.stringify(claudeLog(root));
  await fs.mkdir(folder, { recursive: true });
  if (onWindows) {
    fakeProgram(file, `if (args[0] === '--version') { print('99.0.0'); } else { fs.appendFileSync(${log}, ['CLAUDE_CONFIG_DIR=' + process.env.CLAUDE_CONFIG_DIR, ...args, ''].join('\\n')); setInterval(() => undefined, 60_000); }`);
  } else {
    // `sh` e sem `exec`: o processo precisa continuar se chamando `claude`, senão o Bento acha que ele saiu e o reabre.
    await fs.writeFile(file, `#!/bin/sh\nif [ "$1" = --version ]; then echo 99.0.0; exit; fi\nprintf '%s\\n' "CLAUDE_CONFIG_DIR=$CLAUDE_CONFIG_DIR" "$@" >> ${log}\nsleep infinity\n`, { mode: 0o755 });
  }
  return folder;
}

/** Abre o Bento com todos os dados dentro de `root`. */
export async function launchBento(root: string): Promise<ElectronApplication> {
  const { ELECTRON_RUN_AS_NODE: _node, ...env } = process.env as Record<string, string>;
  return electron.launch({
    // A página lembra o que ficou aberto (R86): sem pasta própria, um teste herdaria o painel do anterior.
    args: ['--no-sandbox', '--ozone-platform-hint=auto', `--user-data-dir=${path.join(root, 'electron')}`, MAIN_ENTRY],
    env: {
      ...env,
      PATH: [await idleClaude(root), process.env['PATH']].join(path.delimiter),
      BENTO_REGISTRY_PATH: path.join(root, 'registry.json'),
      BENTO_TABS_PATH: path.join(root, 'tabs.json'),
      BENTO_WORKTREES_DIR: path.join(root, 'worktrees'),
      BENTO_TMUX_SOCKET: socketPath(root),
      BENTO_MCP_DIR: path.join(root, 'mcp'),
      BENTO_CLAUDE_ACCOUNTS_PATH: path.join(root, 'claude-accounts.json'),
      BENTO_CLAUDE_ACCOUNTS_DIR: path.join(root, 'claude-profiles'),
      BENTO_VAULT_PATH: path.join(root, 'vault.json')
    }
  });
}

const socketPath = (root: string): string => path.join(root, 'tmux', 'bento.sock');
const tmux = (root: string, ...args: string[]): Promise<unknown> => run('/usr/bin/tmux', ['-S', socketPath(root), ...args]);
const sessionService = (root: string): SessionServiceClient =>
  new SessionServiceClient({ address: sessionAddressOf(socketPath(root)), startService: () => undefined });

/** A sessão de terminal existe em quem as guarda: o tmux no Linux, o serviço de sessões no Windows. */
export async function hasSession(root: string, name: string): Promise<boolean> {
  if (onWindows) {
    return (await sessionService(root).list()).some((session) => session.name === name);
  }
  return tmux(root, 'has-session', '-t', `=${name}`).then(() => true, () => false);
}

/** Fecha o Bento e as sessões dele e apaga a pasta do teste. */
export async function closeBento(app: ElectronApplication | null, root: string): Promise<void> {
  const main = app?.process();
  if (app && main && main.exitCode === null) {
    const closed = new Promise((resolve) => main.once('exit', resolve));
    await app.evaluate(({ app: electronApp }) => void setImmediate(() => electronApp.quit())).catch(() => undefined);
    await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 3000))]);
    main.kill('SIGKILL');
  }
  await (onWindows ? sessionService(root).stop() : tmux(root, 'kill-server')).catch(() => undefined);
  await removeTree(root);
}
