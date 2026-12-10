import { describe, expect, it } from 'vitest';
import { type ResolvedExecutionCredentials } from '@bento/core-domain';
import {
  AnthropicApiStrategy,
  OAuthClaudeCliStrategy,
  resolvePermissionMode
} from './ClaudeExecutionStrategy';

function makeOAuthCredentials(): ResolvedExecutionCredentials {
  return {
    account: {
      id: 'acc-oauth',
      label: 'Claude Empresa',
      authKind: 'oauth_cli',
      configDir: '/tmp/bento-oauth-profile',
      defaultModel: 'claude-sonnet-4-5',
      createdAt: '2026-12-08T00:00:00.000Z'
    },
    model: 'claude-sonnet-4-5',
    executionEnv: {
      env: { CLAUDE_CONFIG_DIR: '/tmp/bento-oauth-profile' },
      removedKeys: ['ANTHROPIC_API_KEY']
    }
  };
}

function makeTokenCredentials(): ResolvedExecutionCredentials {
  return {
    account: {
      id: 'acc-token',
      label: 'API Token',
      authKind: 'api_token',
      configDir: null,
      defaultModel: 'claude-opus-4-1',
      createdAt: '2026-12-08T00:00:00.000Z'
    },
    model: 'claude-opus-4-1',
    executionEnv: {
      env: { ANTHROPIC_API_KEY: 'sk-ant-test-secret' },
      removedKeys: ['CLAUDE_CONFIG_DIR']
    }
  };
}

describe('resolvePermissionMode', () => {
  it('usa auto por padrão e aceita só modos conhecidos', () => {
    expect(resolvePermissionMode({})).toBe('auto');
    expect(resolvePermissionMode({ BENTO_CLAUDE_PERMISSION_MODE: 'acceptEdits' })).toBe('acceptEdits');
    expect(resolvePermissionMode({ BENTO_CLAUDE_PERMISSION_MODE: 'qualquer-coisa' })).toBe('auto');
  });
});

describe('ClaudeExecutionStrategy (Runtime Unificado)', () => {
  it('executa claude CLI com CLAUDE_CONFIG_DIR isolado e sem ANTHROPIC_API_KEY', async () => {
    let capturedBin = '';
    let capturedArgs: ReadonlyArray<string> = [];
    let capturedCwd = '';
    let capturedEnv: Readonly<Record<string, string>> = {};

    const strategy = new OAuthClaudeCliStrategy(
      { findClaudeBinary: async () => '/usr/local/bin/claude' },
      async (request) => {
        capturedBin = request.binaryPath;
        capturedArgs = request.args;
        capturedCwd = request.cwd;
        capturedEnv = request.env;
        return { stdout: 'Resposta real do Claude Code!\n', stderr: '' };
      },
      async () => true
    );

    const reply = await strategy.execute({
      credentials: makeOAuthCredentials(),
      workingDirectory: '/tmp/worktree-1',
      prompt: 'Explique este arquivo',
      mentions: ['src/app.ts'],
      history: []
    });

    expect(reply).toBe('Resposta real do Claude Code!');
    expect(capturedBin).toBe('/usr/local/bin/claude');
    expect(capturedCwd).toBe('/tmp/worktree-1');
    expect(capturedArgs).toContain('-p');
    expect(capturedArgs).toContain('sonnet');
    expect(capturedArgs.slice(capturedArgs.indexOf('--permission-mode'))[1]).toBe('auto');
    expect(capturedEnv['CLAUDE_CONFIG_DIR']).toBe('/tmp/bento-oauth-profile');
    expect(capturedEnv['ANTHROPIC_API_KEY']).toBeUndefined();
  });

  it('mostra o motivo do evento result quando o CLI sai com erro e o stderr vem vazio', async () => {
    const strategy = new OAuthClaudeCliStrategy(
      { findClaudeBinary: async () => '/usr/local/bin/claude' },
      async ({ onStdoutLine: onLine }) => {
        onLine?.(JSON.stringify({ type: 'result', is_error: true, result: 'Limite de uso atingido' }));
        throw Object.assign(new Error('Claude Code encerrou com código 1.'), { stderr: '' });
      },
      async () => true
    );

    await expect(
      strategy.execute({
        credentials: makeOAuthCredentials(),
        workingDirectory: '/tmp/worktree-1',
        prompt: 'oi',
        mentions: [],
        history: []
      })
    ).rejects.toThrow('Limite de uso atingido');
  });

  it('envia --effort só quando o esforço foi escolhido', async () => {
    const calls: Array<ReadonlyArray<string>> = [];
    const strategy = new OAuthClaudeCliStrategy(
      { findClaudeBinary: async () => '/usr/local/bin/claude' },
      async ({ args }) => {
        calls.push(args);
        return { stdout: 'ok\n', stderr: '' };
      },
      async () => true
    );
    const base = {
      credentials: makeOAuthCredentials(),
      workingDirectory: '/tmp/worktree-1',
      prompt: 'oi',
      mentions: [],
      history: []
    };
    await strategy.execute(base);
    await strategy.execute({ ...base, effort: 'high' });
    expect(calls[0]).not.toContain('--effort');
    expect(calls[1]?.slice(calls[1].indexOf('--effort'), calls[1].indexOf('--effort') + 2)).toEqual([
      '--effort',
      'high'
    ]);
  });

  it('retorna erro claro quando o diretório do projeto não existe no disco (evita ENOENT enganoso)', async () => {
    const strategy = new OAuthClaudeCliStrategy(
      { findClaudeBinary: async () => '/home/user/.local/bin/claude' },
      async () => ({ stdout: '', stderr: '' }),
      async () => false
    );

    await expect(
      strategy.execute({
        credentials: makeOAuthCredentials(),
        workingDirectory: '/caminho/inexistente/falcon',
        prompt: 'oi',
        mentions: [],
        history: []
      })
    ).rejects.toThrow('Diretório do projeto não encontrado no disco: "/caminho/inexistente/falcon"');
  });

  it('executa Anthropic Messages API usando x-api-key quando conta é API Token', async () => {
    let capturedUrl = '';
    let capturedApiKey = '';

    const strategy = new AnthropicApiStrategy(async (url, init) => {
      capturedUrl = url;
      capturedApiKey = init.headers['x-api-key'] ?? '';
      return {
        ok: true,
        status: 200,
        json: async () => ({
          content: [{ type: 'text', text: 'Resposta real via API Anthropic!' }]
        })
      };
    });

    const reply = await strategy.execute({
      credentials: makeTokenCredentials(),
      workingDirectory: '/tmp/worktree-1',
      prompt: 'Olá Claude',
      mentions: [],
      history: []
    });

    expect(capturedUrl).toBe('https://api.anthropic.com/v1/messages');
    expect(capturedApiKey).toBe('sk-ant-test-secret');
    expect(reply).toBe('Resposta real via API Anthropic!');
  });
});
