import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TmuxCliSessionAdapter } from '../../task-tabs';
import { CommandHistory } from './CommandHistory';
import { ShellCommandSpool } from './ShellCommandSpool';
import { installShellHistoryHooks, shellHistoryPaths } from './ShellHistoryHooks';

const TMUX = '/usr/bin/tmux';
const SESSION = 'bento_proj_1_ab12';
const FISH = ['/usr/bin/fish', '/bin/fish'].find((candidate) => fs.existsSync(candidate));
const BASH = '/bin/bash';

let dir = '';
const originalShell = process.env['SHELL'];

afterEach(async () => {
  try {
    execFileSync(TMUX, ['-S', path.join(dir, 'tmux.sock'), 'kill-server'], { stdio: 'ignore' });
  } catch {
    // Servidor já parado.
  }
  process.env['SHELL'] = originalShell;
  // O shell do tmux morto ainda grava o histórico na saída: a limpeza tenta de novo.
  await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Shell real num tmux de socket temporário (nunca o do Bento), com HOME de teste: o terminal comum
 * abre pelo roteiro do hook, recebe as linhas digitadas e a fila vira histórico da aba.
 */
async function typeInRegularTerminal(shell: string, profile: Record<string, string>, lines: ReadonlyArray<string>, recorded = 0) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-shell-history-'));
  const home = path.join(dir, 'home');
  fs.mkdirSync(path.join(home, '.config'), { recursive: true });
  for (const [name, content] of Object.entries(profile)) {
    fs.writeFileSync(path.join(home, name), content);
  }
  const paths = shellHistoryPaths(dir);
  expect(installShellHistoryHooks(paths)).toBe(true);
  // O tmux tira o `default-shell` do SHELL de quem sobe o servidor (no Bento, o da pessoa).
  process.env['SHELL'] = shell;
  const socket = path.join(dir, 'tmux.sock');
  const adapter = new TmuxCliSessionAdapter(socket, TMUX, async () => ({}), paths);
  await adapter.ensureSession({ sessionName: SESSION, workingDirectory: dir, tabIndex: 1, portOffset: 0, environment: { HOME: home, XDG_CONFIG_HOME: path.join(home, '.config') } });
  await pause(1500);
  for (const line of lines) {
    execFileSync(TMUX, ['-S', socket, 'send-keys', '-t', SESSION, '-l', line]);
    execFileSync(TMUX, ['-S', socket, 'send-keys', '-t', SESSION, 'Enter']);
    await pause(500);
  }
  await pause(800);
  const history = new CommandHistory({ root: path.join(dir, 'history'), scrub: async (_tab, text) => text });
  const spool = new ShellCommandSpool({ directory: paths.spoolDir, history, tabOfSession: async () => 'tab-1', recorded: () => undefined });
  // Máquina carregada demora a terminar o último comando: a fila é lida até todos terem fim.
  const finished = async () => {
    await spool.drain();
    const entries = await history.list('tab-1');
    return entries.filter((entry) => entry.status !== 'rodando').length;
  };
  await expect.poll(finished, { timeout: 15_000, interval: 250 }).toBe(recorded);
  const screen = execFileSync(TMUX, ['-S', socket, 'capture-pane', '-p', '-t', SESSION]).toString();
  return { entries: await history.list('tab-1'), screen, spoolDir: paths.spoolDir };
}

const LINES = ['echo bento-oi', 'false', ' echo bento-privado', 'cd /; ls /nao-existe-bento'];

describe.skipIf(!fs.existsSync(TMUX))('terminal comum grava os comandos digitados (R71, shells reais)', () => {
  it.skipIf(!FISH)('fish: comando, pasta e código; espaço no começo não grava', async () => {
    const { entries } = await typeInRegularTerminal(FISH ?? '', {}, LINES, 3);
    expect(entries.map(({ command, cwd, status, exitCode, origin }) => ({ command, cwd, status, exitCode, origin }))).toEqual([
      { command: 'cd /; ls /nao-existe-bento', cwd: dir, status: 'erro', exitCode: 2, origin: 'terminal' },
      { command: 'false', cwd: dir, status: 'erro', exitCode: 1, origin: 'terminal' },
      { command: 'echo bento-oi', cwd: dir, status: 'ok', exitCode: 0, origin: 'terminal' }
    ]);
  }, 30_000);

  it.skipIf(!fs.existsSync(BASH))('bash: lê o perfil de login, mantém o PROMPT_COMMAND dela, grava repetido e pula o privado', async () => {
    const profile = { '.profile': 'HISTCONTROL=ignoreboth\nPROMPT_COMMAND="BENTO_PC=1;"\n' };
    const { entries, screen } = await typeInRegularTerminal(BASH, profile, [...LINES, 'false', 'false', 'echo "pc=$BENTO_PC status=$?"'], 6);
    expect(entries.map(({ command, status }) => `${status} ${command}`)).toEqual([
      'ok echo "pc=$BENTO_PC status=$?"',
      'erro false',
      'erro false',
      'erro cd /; ls /nao-existe-bento',
      'erro false',
      'ok echo bento-oi'
    ]);
    // O `$?` que a pessoa vê continua sendo o do comando dela, e o PROMPT_COMMAND dela segue rodando.
    expect(screen).toContain('pc=1 status=1');
  }, 30_000);

  it.skipIf(!fs.existsSync(BASH))('bash com trap DEBUG próprio e shell sem suporte: abre normal e não grava nada', async () => {
    const trapped = await typeInRegularTerminal(BASH, { '.profile': "trap 'true' DEBUG\n" }, ['echo bento-vivo-$((20+1))']);
    expect(trapped.entries).toEqual([]);
    expect(trapped.screen).toContain('bento-vivo-21');
    execFileSync(TMUX, ['-S', path.join(dir, 'tmux.sock'), 'kill-server']);
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    const plain = await typeInRegularTerminal('/bin/sh', {}, ['echo bento-sh-$((40+2))']);
    expect(plain.entries).toEqual([]);
    expect(plain.screen).toContain('bento-sh-42');
    expect(fs.readdirSync(plain.spoolDir)).toEqual([]);
  }, 40_000);
});
