import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Project, ProjectPath, Workspace, WorkspaceName } from '@bento/core-domain';
import { JsonFileWorkspaceRepository } from './JsonFileWorkspaceRepository';

const tempDirs: string[] = [];

async function createTempRegistryPath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-registry-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'nested', 'registry.json');
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('JsonFileWorkspaceRepository (Integração em Disco)', () => {
  it('retorna lista vazia quando arquivo ainda não existe e persiste atomicamente', async () => {
    const filePath = await createTempRegistryPath();
    const repo = new JsonFileWorkspaceRepository(filePath);

    expect(await repo.findAll()).toEqual([]);

    const nameRes = WorkspaceName.create('Falcon');
    const pathRes = ProjectPath.create('/home/dev/projeto-x');
    if (!nameRes.ok || !pathRes.ok) {
      throw new Error('Falha ao criar VOs de teste');
    }

    const ws = Workspace.create({ id: 'ws-1', name: nameRes.value });
    ws.attachProject(Project.create({ id: 'p-1', path: pathRes.value }));
    await repo.save(ws);

    const reloaded = await repo.findAll();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0]?.name.value).toBe('Falcon');
    expect(reloaded[0]?.projects[0]?.path.value).toBe('/home/dev/projeto-x');

    const filesInDir = await fs.readdir(path.dirname(filePath));
    expect(filesInDir).toEqual(['registry.json']);

    await repo.delete('ws-1');
    expect(await repo.findAll()).toEqual([]);
  });

  it('rejeita leitura quando registry.json está corrompido ou fora do schema', async () => {
    const filePath = await createTempRegistryPath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, '{"version": 99, "workspaces": "invalido"}', 'utf-8');

    const repo = new JsonFileWorkspaceRepository(filePath);
    await expect(repo.findAll()).rejects.toThrow('Falha ao ler registry.json');
  });
});
