import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { TmuxCliSessionAdapter } from '../../task-tabs';
import { claudeUnder, parseProcesses, TmuxClaudeSessionReader } from './TmuxClaudeSessionReader';

const run = promisify(execFile);

describe('processo do Claude na aba', () => {
  const ps = ' 10 1 sh -c x\n 11 10 /usr/bin/claude --resume y\n 12 11 node mcp.js\n';

  it('acha o claude e percebe comando dele rodando', () => {
    expect(claudeUnder(parseProcesses(ps), 10)).toEqual({ busy: false, projectBrowser: false, denialPassed: false });
    expect(claudeUnder(parseProcesses(`${ps} 13 12 /bin/bash -c source /c/shell-snapshots/s.sh`), 10)).toEqual({ busy: true, projectBrowser: false, denialPassed: false });
    expect(claudeUnder(parseProcesses(ps), 99)).toBeNull();
  });

  it('fora do AppImage o bento-browser é o cli do @playwright/mcp: o --cdp-endpoint o distingue', () => {
    expect(claudeUnder(parseProcesses(`${ps} 13 11 node /r/node_modules/@playwright/mcp/cli.js --cdp-endpoint http://127.0.0.1:1`), 10)?.projectBrowser).toBe(false);
  });

  it('sabe se o Claude nasceu já com a negação', () => {
    const denied = ' 10 1 sh -c x\n 11 10 /usr/bin/claude --settings {"deniedMcpServers":[{"serverName":"playwright"}]}\n';
    expect(claudeUnder(parseProcesses(denied), 10)?.denialPassed).toBe(true);
  });

  it('percebe o Playwright do projeto embaixo do Claude; o bento-browser não conta', () => {
    const own = `${ps} 13 11 /app/bento-ide /c/mcp/bento-browser-mcp.cjs --cdp-endpoint http://127.0.0.1:1`;
    expect(claudeUnder(parseProcesses(own), 10)?.projectBrowser).toBe(false);
    expect(claudeUnder(parseProcesses(`${own}\n 14 11 npm exec @playwright/mcp@latest --browser chromium`), 10)?.projectBrowser).toBe(true);
    expect(claudeUnder(parseProcesses(`${own}\n 14 11 node /n/.bin/playwright-mcp`), 10)?.projectBrowser).toBe(true);
  });
});

describe('sessão real do tmux', () => {
  let base: string;
  afterEach(async () => {
    await run('/usr/bin/tmux', ['-S', path.join(base, 's'), 'kill-server']).catch(() => undefined);
    await fs.rm(base, { recursive: true, force: true, maxRetries: 5 });
  });

  it('lê conta e tela, e o respawn troca o processo sem fechar a sessão', async () => {
    base = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-reopen-'));
    const fake = path.join(base, 'claude');
    await fs.symlink('/bin/sleep', fake);
    const tmux = new TmuxCliSessionAdapter(path.join(base, 's'));
    await tmux.ensureSession({
      sessionName: 'bento_t_claude',
      workingDirectory: base,
      tabIndex: 0,
      portOffset: 0,
      environment: { CLAUDE_CONFIG_DIR: '/conta' },
      command: `printf '> \\n'; ${fake} 60; :`
    });
    const reader = new TmuxClaudeSessionReader(path.join(base, 's'));
    await new Promise((resolve) => setTimeout(resolve, 300));
    const session = await reader.read('bento_t');
    expect(session).toMatchObject({ configDir: '/conta', hasRunningCommand: false });
    expect(session?.screen).toMatch(/^>/);
    expect(Date.now() / 1000 - (session?.lastActivityEpochSec ?? 0)).toBeLessThan(10);

    await tmux.respawn('bento_t_claude', base, `echo "novo $CLAUDE_CONFIG_DIR"; ${fake} 61; :`);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect((await reader.read('bento_t'))?.screen).toContain('novo /conta');
    expect(await reader.read('bento_outra')).toBeNull();
  });
});
