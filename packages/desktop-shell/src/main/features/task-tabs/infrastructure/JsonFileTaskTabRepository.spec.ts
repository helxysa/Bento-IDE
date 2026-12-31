import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { TaskTab, type TaskTabSnapshot } from '@bento/core-domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JsonFileTaskTabRepository } from './JsonFileTaskTabRepository';

let tempDir = '';
let filePath = '';

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-tabs-repo-'));
  filePath = path.join(tempDir, 'tabs.json');
});

afterEach(async () => {
  await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

function tabOf(id: string, projectId = 'proj-1'): TaskTab {
  const snapshot: TaskTabSnapshot = {
    id,
    workspaceId: 'ws-1',
    projectId,
    title: `Aba ${id}`,
    index: 1,
    status: 'active',
    workspaceDirectory: `/tmp/wt/${id}`,
    branchName: `bento/${id}`,
    baseBranch: null,
    isRootTab: false,
    tmuxSessionName: `bento-${id}`,
    portOffset: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    checkouts: []
  };
  const result = TaskTab.rehydrate(snapshot);
  if (!result.ok) {
    throw result.error;
  }
  return result.value;
}

describe('JsonFileTaskTabRepository', () => {
  it('sem arquivo, lista vazia e findById nulo', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    expect(await repo.findByProject('proj-1')).toEqual([]);
    expect(await repo.findById('x')).toBeNull();
    expect(await repo.findAll()).toEqual([]);
  });

  it('salva, relê por projeto e por id', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    await repo.saveMany([tabOf('a'), tabOf('b'), tabOf('c', 'proj-2')]);
    const doProjeto = await repo.findByProject('proj-1');
    expect(doProjeto.map((tab) => tab.id)).toEqual(['a', 'b']);
    expect((await repo.findById('c'))?.projectId).toBe('proj-2');
    expect((await repo.findAll()).map((tab) => tab.id)).toEqual(['a', 'b', 'c']);
  });

  it('save com o mesmo id substitui em vez de duplicar', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    await repo.save(tabOf('a'));
    await repo.save(tabOf('a'));
    expect(await repo.findByProject('proj-1')).toHaveLength(1);
  });

  it('delete remove só a aba pedida', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    await repo.saveMany([tabOf('a'), tabOf('b')]);
    await repo.delete('a');
    expect((await repo.findByProject('proj-1')).map((tab) => tab.id)).toEqual(['b']);
  });

  it('arquivo com formato inválido falha com mensagem clara', async () => {
    await fs.writeFile(filePath, '{"version":2}', 'utf-8');
    const repo = new JsonFileTaskTabRepository(filePath);
    await expect(repo.findByProject('proj-1')).rejects.toThrow(/Falha ao ler tabs\.json/);
  });

  it('guarda a leitura em memória e relê quando o arquivo muda por fora', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    await repo.saveMany([tabOf('a')]);
    const raw = await fs.readFile(filePath, 'utf-8');
    // Outro processo grava de forma atômica (inode novo): a leitura seguinte vê a mudança.
    const outside = JSON.parse(raw) as { tabs: Array<{ title: string }> };
    outside.tabs[0]!.title = 'Mudou por fora';
    await fs.writeFile(`${filePath}.tmp`, JSON.stringify(outside), 'utf-8');
    await fs.rename(`${filePath}.tmp`, filePath);
    expect((await repo.findById('a'))?.toSnapshot().title).toBe('Mudou por fora');
    await fs.rm(filePath);
    expect(await repo.findAll()).toEqual([]);
  });

  it('a tag persiste; registro sem tag ou com tag inválida carrega sem ela', async () => {
    const repo = new JsonFileTaskTabRepository(filePath);
    const tagged = tabOf('a');
    tagged.applyTag('feat');
    await repo.saveMany([tagged, tabOf('b')]);
    expect((await repo.findById('a'))?.tag).toBe('feat');
    expect((await repo.findById('b'))?.tag).toBeUndefined();
    const raw = await fs.readFile(filePath, 'utf-8');
    await fs.writeFile(`${filePath}.tmp`, raw.replace('"feat"', '"nome-grande-demais"'), 'utf-8');
    await fs.rename(`${filePath}.tmp`, filePath);
    expect((await repo.findById('a'))?.tag).toBeUndefined();
  });
});
