import { describe, expect, it, vi } from 'vitest';
import { type DockerControlGateway, type DockerEventsGateway } from '../domain/ResourcePorts';
import { type ProjectResourcesReader } from './GetProjectResourcesUseCase';
import { RemoveVolumeUseCase } from './RemoveVolumeUseCase';
import { RemoveWorktreeUseCase } from './RemoveWorktreeUseCase';
import { type ContainerResourceDto, type ProjectResourcesDto, type WorktreeResourceDto } from './ResourcesDto';
import { ToggleContainerUseCase } from './ToggleContainerUseCase';
import { WatchDockerChangesUseCase } from './WatchDockerChangesUseCase';

function container(name: string, state: string): ContainerResourceDto {
  return { name, service: name, image: 'postgres:16', state, health: null, startedAt: null, restartCount: 0, ports: [], cpuPercent: null, memoryBytes: null, owner: null };
}

function worktree(directory: string, extra: Partial<WorktreeResourceDto> = {}): WorktreeResourceDto {
  return { directory, label: directory, isRoot: false, branchName: null, tabTitles: [], dirty: false, diskBytes: null, memoryBytes: 0, ...extra };
}

const resources: ProjectResourcesDto = {
  generatedAt: '2026-12-15T00:00:00.000Z',
  projectRoot: '/p',
  diskBytes: null,
  memoryBytes: 0,
  worktrees: [
    worktree('/p', { isRoot: true }),
    worktree('/p/worktrees/aberta', { tabTitles: ['Aba 2'] }),
    worktree('/p/worktrees/limpa'),
    worktree('/p/worktrees/suja', { dirty: true })
  ],
  docker: {
    available: true,
    groups: [
      { kind: 'environment', label: 'worktrees/limpa', containers: [container('db', 'running'), container('cache', 'exited')] },
      { kind: 'outside', label: null, containers: [container('alheio', 'running')] }
    ],
    volumes: [
      { name: 'dados', sizeBytes: 10, inUse: true, inUseByRunning: true },
      { name: 'livre', sizeBytes: 10, inUse: false, inUseByRunning: false }
    ],
    images: [],
    alerts: []
  },
  reclaim: []
};

const reader: ProjectResourcesReader = { execute: async () => resources };

function dockerSpy(): DockerControlGateway & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    start: async (name) => void calls.push(`start ${name}`),
    stop: async (name) => void calls.push(`stop ${name}`),
    removeVolume: async (name) => void calls.push(`volume rm ${name}`),
    removeStoppedContainer: async (name) => void calls.push(`container rm ${name}`),
    removeUnusedImage: async (name) => void calls.push(`image rm ${name}`),
    pruneBuildCache: async () => void calls.push('builder prune')
  };
}

describe('ToggleContainerUseCase', () => {
  it('desliga container ligado do projeto com docker stop', async () => {
    const docker = dockerSpy();
    await new ToggleContainerUseCase(reader, docker).execute('t1', 'db', false);
    expect(docker.calls).toEqual(['stop db']);
  });

  it('religa container desligado com docker start (o mesmo container)', async () => {
    const docker = dockerSpy();
    await new ToggleContainerUseCase(reader, docker).execute('t1', 'cache', true);
    expect(docker.calls).toEqual(['start cache']);
  });

  it('não faz nada se já está no estado pedido', async () => {
    const docker = dockerSpy();
    await new ToggleContainerUseCase(reader, docker).execute('t1', 'db', true);
    expect(docker.calls).toEqual([]);
  });

  it('recusa container de fora do projeto ou desconhecido', async () => {
    const docker = dockerSpy();
    const useCase = new ToggleContainerUseCase(reader, docker);
    await expect(useCase.execute('t1', 'alheio', false)).rejects.toThrow('não é deste projeto');
    await expect(useCase.execute('t1', 'nada', true)).rejects.toThrow('não é deste projeto');
    expect(docker.calls).toEqual([]);
  });
});

describe('RemoveVolumeUseCase', () => {
  it('apaga volume livre do projeto', async () => {
    const docker = dockerSpy();
    await new RemoveVolumeUseCase(reader, docker).execute('t1', 'livre');
    expect(docker.calls).toEqual(['volume rm livre']);
  });

  it('bloqueia volume em uso por container ligado e volume de fora', async () => {
    const docker = dockerSpy();
    const useCase = new RemoveVolumeUseCase(reader, docker);
    await expect(useCase.execute('t1', 'dados')).rejects.toThrow('Desligue o container antes');
    await expect(useCase.execute('t1', 'outro')).rejects.toThrow('não é deste projeto');
    expect(docker.calls).toEqual([]);
  });
});

describe('RemoveWorktreeUseCase', () => {
  function removalSpy() {
    const calls: Array<{ directory: string; force: boolean }> = [];
    return { calls, remove: async (directory: string, options: { force: boolean }) => void calls.push({ directory, force: options.force }) };
  }

  it('apaga worktree limpa sem aba, sem force', async () => {
    const removal = removalSpy();
    await new RemoveWorktreeUseCase(reader, removal).execute('t1', '/p/worktrees/limpa/', false);
    expect(removal.calls).toEqual([{ directory: '/p/worktrees/limpa', force: false }]);
  });

  it('worktree suja só sai com force (R20)', async () => {
    const removal = removalSpy();
    const useCase = new RemoveWorktreeUseCase(reader, removal);
    await expect(useCase.execute('t1', '/p/worktrees/suja', false)).rejects.toThrow('não commitadas');
    expect(removal.calls).toEqual([]);
    await useCase.execute('t1', '/p/worktrees/suja', true);
    expect(removal.calls).toEqual([{ directory: '/p/worktrees/suja', force: true }]);
  });

  it('nunca apaga a raiz, worktree com aba ou pasta de fora', async () => {
    const removal = removalSpy();
    const useCase = new RemoveWorktreeUseCase(reader, removal);
    await expect(useCase.execute('t1', '/p', true)).rejects.toThrow('raiz');
    await expect(useCase.execute('t1', '/p/worktrees/aberta', true)).rejects.toThrow('aba aberta');
    await expect(useCase.execute('t1', '/outro', true)).rejects.toThrow('não é uma worktree');
    expect(removal.calls).toEqual([]);
  });
});

describe('WatchDockerChangesUseCase', () => {
  function eventsFake() {
    const state = { watches: 0, stops: 0, emit: () => undefined as void };
    const gateway: DockerEventsGateway = {
      watch: (onChange) => {
        state.watches += 1;
        state.emit = onChange;
        return { stop: () => void (state.stops += 1) };
      }
    };
    return { state, gateway };
  }

  it('um docker events para vários observadores; para quando o último sai', () => {
    const { state, gateway } = eventsFake();
    const useCase = new WatchDockerChangesUseCase(gateway, 0);
    useCase.subscribe('a', () => undefined);
    useCase.subscribe('b', () => undefined);
    expect(state.watches).toBe(1);
    useCase.unsubscribe('a');
    expect(state.stops).toBe(0);
    useCase.unsubscribe('b');
    expect(state.stops).toBe(1);
  });

  it('rajada de eventos vira um aviso só para cada observador', () => {
    vi.useFakeTimers();
    const { state, gateway } = eventsFake();
    const useCase = new WatchDockerChangesUseCase(gateway, 400);
    const seen: string[] = [];
    useCase.subscribe('a', () => seen.push('a'));
    state.emit();
    state.emit();
    state.emit();
    vi.advanceTimersByTime(400);
    expect(seen).toEqual(['a']);
    useCase.unsubscribe('a');
    vi.useRealTimers();
  });
});
