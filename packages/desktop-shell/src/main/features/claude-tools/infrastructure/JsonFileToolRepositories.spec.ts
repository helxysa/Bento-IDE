import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectMode } from '@bento/test-support';
import { JsonFileToolChoicesRepository } from './JsonFileToolChoicesRepository';
import { JsonFileToolStampsRepository } from './JsonFileToolStampsRepository';

let base: string;
beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-repo-'));
});
afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true, maxRetries: 5 });
});

describe('JsonFileToolChoicesRepository', () => {
  it('guarda o desligado por projeto', async () => {
    const choices = new JsonFileToolChoicesRepository(path.join(base, 'c.json'));
    await Promise.all([choices.setEnabled('/a', 'mcp:x', false), choices.setEnabled('/b', 'mcp:y', false)]);
    expect([...(await choices.readOff('/a'))]).toEqual(['mcp:x']);
    await choices.setEnabled('/a', 'mcp:x', true);
    expect([...(await choices.readOff('/a'))]).toEqual([]);
    expect([...(await choices.readOff('/b'))]).toEqual(['mcp:y']);
  });
});

describe('JsonFileToolStampsRepository', () => {
  it('marca só o resumo, e o MCP da aba fica 0600', async () => {
    const stamps = new JsonFileToolStampsRepository(base);
    expect(await stamps.isCurrent('t', '')).toBe(true);
    expect(await stamps.isCurrent('t', 'token-secreto')).toBe(false);
    await stamps.write('t', 'token-secreto');
    expect(await stamps.isCurrent('t', 'token-secreto')).toBe(true);
    expect(await fs.readFile(path.join(base, 'launches.json'), 'utf-8')).not.toContain('secreto');

    const file = await stamps.writeMcpConfig('t', { a: { command: 'a' } });
    expectMode(file as string, 0o600);
    expect(await stamps.writeMcpConfig('t', {})).toBeNull();
    expect(await stamps.writeMcpConfig('../x', { a: {} })).toBeNull();
  });
});
