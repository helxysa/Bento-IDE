import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deriveAgentStatus } from '@bento/core-domain';
import { TmuxAgentProbe } from './TmuxAgentProbe';

const execFileAsync = promisify(execFile);
const TMUX = '/usr/bin/tmux';
const hasTmux = fs.existsSync(TMUX);

let dir: string;
let socket: string;

async function tmux(...args: string[]): Promise<void> {
  await execFileAsync(TMUX, ['-S', socket, ...args]);
}

async function pause(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

// Fluxo real, sem janela: sessões tmux de verdade num socket temporário, com um processo chamado
// `claude` (link para `sleep`) no lugar do Claude Code.
describe.skipIf(!hasTmux)('TmuxAgentProbe com tmux real', () => {
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-agents-'));
    socket = path.join(dir, 'tmux.sock');
    fs.symlinkSync('/bin/sleep', path.join(dir, 'claude'));
  });

  afterAll(async () => {
    await tmux('kill-server').catch(() => undefined);
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it('distingue claude ativo, claude encerrado e sem sessão', async () => {
    const claude = path.join(dir, 'claude');
    const title = (text: string) => `printf '\\033]2;${text}\\007'`;
    // Aba A: claude vivo e ocioso (✳).
    await tmux('new-session', '-d', '-s', 'tabA_claude', 'sh', '-c', `${title('✳ Refatorar login')}; ${claude} 300`);
    // Aba B: claude vivo com spinner braille (trabalhando).
    await tmux('new-session', '-d', '-s', 'tabB_claude', 'sh', '-c', `${title('⠂ Criar testes')}; ${claude} 300`);
    // Aba C: o claude já saiu; sobrou o shell.
    await tmux('new-session', '-d', '-s', 'tabC_claude', 'sh', '-c', `${title('✳ Antigo')}; ${claude} 0; sleep 300`);
    await pause(800);

    const probes = await new TmuxAgentProbe(socket).probeAll(['tabA', 'tabB', 'tabC', 'tabD']);
    const status = (name: string) =>
      deriveAgentStatus(probes.get(name) ?? { sessionExists: false, claudeRunning: false, paneTitle: '', lastActivityEpochSec: 0 });

    expect(probes.get('tabA')?.paneTitle).toBe('✳ Refatorar login');
    expect(status('tabA')).toBe('active');
    expect(status('tabB')).toBe('active');
    expect(probes.get('tabC')?.claudeRunning).toBe(false);
    expect(status('tabC')).toBe('inactive');
    expect(status('tabD')).toBe('inactive');
  });

  it('sem servidor tmux, nenhuma sessão (não quebra)', async () => {
    const probes = await new TmuxAgentProbe(path.join(dir, 'inexistente.sock')).probeAll(['tabA']);
    expect(probes.size).toBe(0);
  });
});
