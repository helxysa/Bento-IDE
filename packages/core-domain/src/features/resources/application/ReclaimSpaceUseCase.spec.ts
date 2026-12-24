import { describe, expect, it } from 'vitest';
import { type ReclaimItem } from '../domain/ReclaimItem';
import { type DockerControlGateway, type WorktreeRemovalGateway } from '../domain/ResourcePorts';
import { type ProjectResourcesReader, type ReadOptions } from './GetProjectResourcesUseCase';
import { ReclaimSpaceUseCase } from './ReclaimSpaceUseCase';
import { type ProjectResourcesDto } from './ResourcesDto';

function reading(reclaim: ReclaimItem[]): ProjectResourcesDto {
  return {
    generatedAt: '2026-12-23T00:00:00.000Z',
    projectRoot: '/p',
    worktrees: [],
    diskBytes: null,
    memoryBytes: 0,
    docker: { available: true, groups: [], volumes: [], images: [], alerts: [] },
    reclaim
  };
}

const item = (id: string, action: ReclaimItem['action']): ReclaimItem => ({ id, scope: 'project', tag: 'safe', title: id, detail: null, sizeBytes: 1, action });

function spies() {
  const calls: string[] = [];
  const docker: DockerControlGateway = {
    start: async (name) => void calls.push(`start ${name}`),
    stop: async (name) => void calls.push(`stop ${name}`),
    removeVolume: async (name) => void calls.push(`volume rm ${name}`),
    removeStoppedContainer: async (name) => void calls.push(`container rm ${name}`),
    removeUnusedImage: async (name) => void calls.push(`image rm ${name}`),
    pruneBuildCache: async () => void calls.push('builder prune')
  };
  const worktrees: WorktreeRemovalGateway = { remove: async (directory, options) => void calls.push(`worktree remove ${directory} ${options.force}`) };
  return { calls, docker, worktrees };
}

function readerOf(items: ReclaimItem[], seen: ReadOptions[] = []): ProjectResourcesReader {
  return {
    execute: async (_tabId, options) => {
      seen.push(options ?? { measureDisk: true });
      return reading(items);
    }
  };
}

describe('ReclaimSpaceUseCase', () => {
  it('relê sem cache e apaga na ordem: containers parados, volumes, imagens e cache de build', async () => {
    const { calls, docker, worktrees } = spies();
    const seen: ReadOptions[] = [];
    const action = { kind: 'remove-docker' as const, containers: ['db3'], volumes: ['aba3_pgdata'], images: ['velha:1'], buildCache: true };
    await new ReclaimSpaceUseCase(readerOf([item('duplicate:pgdata', action)], seen), docker, worktrees).execute('t1', 'duplicate:pgdata');
    expect(seen).toEqual([{ measureDisk: false, fresh: true }]);
    expect(calls).toEqual(['container rm db3', 'volume rm aba3_pgdata', 'image rm velha:1', 'builder prune']);
  });

  it('worktree sai por git worktree remove sem force', async () => {
    const { calls, docker, worktrees } = spies();
    await new ReclaimSpaceUseCase(readerOf([item('worktree:/p/w', { kind: 'worktree', directory: '/p/w' })]), docker, worktrees).execute('t1', 'worktree:/p/w');
    expect(calls).toEqual(['worktree remove /p/w false']);
  });

  it('item que não é proposto agora (sumiu, mudou ou só informativo) não roda nada', async () => {
    const { calls, docker, worktrees } = spies();
    const useCase = new ReclaimSpaceUseCase(readerOf([item('volume:em-uso', null)]), docker, worktrees);
    await expect(useCase.execute('t1', 'volume:em-uso')).rejects.toThrow('Esse item mudou');
    await expect(useCase.execute('t1', 'container:qualquer')).rejects.toThrow('Esse item mudou');
    expect(calls).toEqual([]);
  });
});
