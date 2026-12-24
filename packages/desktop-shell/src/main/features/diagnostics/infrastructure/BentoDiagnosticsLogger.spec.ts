import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BentoDiagnosticsLogger } from './BentoDiagnosticsLogger';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }))
  );
});

describe('BentoDiagnosticsLogger (Logs estruturados e redação de segredos)', () => {
  it('persiste entradas JSONL e mascara automaticamente API keys e Bearer tokens', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-logs-test-'));
    tempDirs.push(dir);
    const logPath = path.join(dir, 'logs', 'bento-error.jsonl');

    const logger = new BentoDiagnosticsLogger(logPath);
    logger.error({
      scope: 'claude-runtime',
      event: 'claude.execute.failed',
      message: 'Falha com chave sk-ant-api03-secret-999 e header Bearer my-jwt-token',
      details: {
        apiKey: 'sk-ant-should-redact',
        workspaceDirectory: '/tmp/projeto'
      },
      error: new Error('Erro interno sk-ant-api03-stack-secret')
    });

    const entries = await logger.readEntries();
    expect(entries).toHaveLength(1);
    const [first] = entries;
    expect(first?.level).toBe('error');
    expect(first?.scope).toBe('claude-runtime');
    expect(first?.message).not.toContain('sk-ant-api03-secret-999');
    expect(first?.message).not.toContain('my-jwt-token');
    expect(first?.details?.['apiKey']).toBe('[REDACTED]');
    expect(first?.details?.['workspaceDirectory']).toBe('/tmp/projeto');
    expect(first?.stack).not.toContain('sk-ant-api03-stack-secret');

    const rawFile = await fs.readFile(logPath, 'utf-8');
    expect(rawFile).not.toContain('sk-ant-api03-secret-999');
    expect(rawFile).not.toContain('sk-ant-should-redact');

    await logger.clear();
    expect(await logger.readEntries()).toHaveLength(0);
  });

  it('marca de tempo leva só o passo e a duração arredondada', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-logs-test-'));
    tempDirs.push(dir);
    const logger = new BentoDiagnosticsLogger(path.join(dir, 'logs', 'bento-error.jsonl'));
    logger.timing('tab.switch', 123.6);
    const [entry] = await logger.readEntries();
    expect(entry).toMatchObject({ level: 'info', scope: 'timing', event: 'tab.switch', message: 'tab.switch: 124 ms', details: { ms: 124 } });
  });
});
