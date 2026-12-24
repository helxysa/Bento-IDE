import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ClaudeAccountLoginRunner } from './ClaudeAccountLoginRunner';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
  );
});

describe('ClaudeAccountLoginRunner (Terminal Interativo OAuth)', () => {
  it('abre terminal interativo com CLAUDE_CONFIG_DIR isolado e sem ANTHROPIC_API_KEY', async () => {
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-login-test-'));
    tempDirs.push(rootDir);

    let capturedCommand = '';
    let capturedArgs: ReadonlyArray<string> = [];
    let capturedEnv: Record<string, string> = {};

    const originalApiKey = process.env['ANTHROPIC_API_KEY'];
    process.env['ANTHROPIC_API_KEY'] = 'sk-ant-should-be-stripped';

    try {
      const runner = new ClaudeAccountLoginRunner(
        rootDir,
        async (bin) => {
          if (bin === 'claude') {
            return '/usr/local/bin/claude';
          }
          if (bin === 'x-terminal-emulator') {
            return '/usr/bin/x-terminal-emulator';
          }
          return null;
        },
        (cmd, args, env) => {
          capturedCommand = cmd;
          capturedArgs = args;
          capturedEnv = env;
        }
      );

      const configDir = runner.resolveAccountConfigDir('acc-corp');
      const result = await runner.launchInteractiveLogin(configDir);

      expect(result.launched).toBe(true);
      expect(capturedCommand).toBe('/usr/bin/x-terminal-emulator');
      expect(capturedArgs[0]).toBe('-e');
      expect(capturedArgs[1]).toBe('bash');
      expect(capturedArgs).toContain(configDir);
      expect(capturedArgs).toContain('/usr/local/bin/claude');
      expect(capturedEnv['CLAUDE_CONFIG_DIR']).toBe(configDir);
      expect(capturedEnv['ANTHROPIC_API_KEY']).toBeUndefined();
    } finally {
      if (originalApiKey === undefined) {
        delete process.env['ANTHROPIC_API_KEY'];
      } else {
        process.env['ANTHROPIC_API_KEY'] = originalApiKey;
      }
    }
  });

  it('retorna orientação clara quando claude CLI não está instalado', async () => {
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-login-missing-'));
    tempDirs.push(rootDir);

    const runner = new ClaudeAccountLoginRunner(rootDir, async () => null);
    const configDir = runner.resolveAccountConfigDir('acc-1');
    const result = await runner.launchInteractiveLogin(configDir);

    expect(result.launched).toBe(false);
    expect(result.message).toContain('claude auth login');
  });

  it('detecta corretamente quando o perfil OAuth possui credenciais gravadas', async () => {
    const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-login-status-'));
    tempDirs.push(rootDir);

    const runner = new ClaudeAccountLoginRunner(rootDir);
    const configDir = runner.resolveAccountConfigDir('acc-oauth');

    expect(await runner.isAccountAuthenticated(configDir)).toBe(false);

    await fs.mkdir(configDir, { recursive: true });
    expect(await runner.isAccountAuthenticated(configDir)).toBe(false);

    await fs.writeFile(
      path.join(configDir, '.credentials.json'),
      JSON.stringify({ claudeAiOauth: { accessToken: 'tok-valid' } }),
      'utf-8'
    );
    expect(await runner.isAccountAuthenticated(configDir)).toBe(true);
  });
});
