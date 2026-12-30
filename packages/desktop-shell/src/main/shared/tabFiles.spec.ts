import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonFileToolStampsRepository } from '../features/claude-tools/infrastructure/JsonFileToolStampsRepository';
import { pruneTabFiles, TAB_ID_PATTERN } from './tabFiles';

const [gone, open] = [crypto.randomUUID(), crypto.randomUUID()];
const HOOKS = new RegExp(`^(${TAB_ID_PATTERN})\\.(?:json|hook-auth)$`);
/** O que mora na mesma pasta e não é de aba. */
const SHARED = ['tool-usage.json', 'browser-usage.json', 'launches.json', 'secret', 'port', 'bento-browser-mcp.cjs'];

let directory: string;
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-tabfiles-'));
  const names = [gone, open].flatMap((id) => [`${id}.json`, `${id}.hook-auth`, `mcp-${id}.json`]);
  await Promise.all([...names, ...SHARED].map((name) => fs.writeFile(path.join(directory, name), '{}')));
});
afterEach(() => fs.rm(directory, { recursive: true, force: true, maxRetries: 5 }));

const listed = async (): Promise<string[]> => (await fs.readdir(directory)).sort();

describe('arquivos de MCP das abas', () => {
  it('apaga só os da aba que saiu; o que não é de aba fica', async () => {
    await pruneTabFiles(directory, HOOKS, (id) => id !== gone);
    expect(await listed()).toEqual([`${open}.hook-auth`, `${open}.json`, `mcp-${gone}.json`, `mcp-${open}.json`, ...SHARED].sort());
  });

  it('extensões: fechar apaga o mcp da aba; na abertura somem os de abas que não existem', async () => {
    const stamps = new JsonFileToolStampsRepository(directory);
    await stamps.removeTab(gone);
    expect(await listed()).not.toContain(`mcp-${gone}.json`);
    expect(await listed()).toContain(`mcp-${open}.json`);
    await stamps.pruneExcept(new Set([crypto.randomUUID()]));
    expect(await listed()).not.toContain(`mcp-${open}.json`);
    expect(await listed()).toContain('launches.json');
  });

  it('lista de abas vazia (registro ausente) ou pasta que não existe: não apaga nada', async () => {
    const before = await listed();
    await new JsonFileToolStampsRepository(directory).pruneExcept(new Set());
    expect(await listed()).toEqual(before);
    await expect(pruneTabFiles(path.join(directory, 'nao-existe'), HOOKS, () => false)).resolves.toBeUndefined();
  });
});
