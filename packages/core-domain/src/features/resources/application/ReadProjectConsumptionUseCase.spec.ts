import { describe, expect, it, vi } from 'vitest';
import { TaskTab, TaskTabTitle, type TaskTabRepository } from '../../task-tabs';
import { type ContainerInfo, type DockerSnapshot, type TabMemory, type TabMemoryOptions, type TabProcesses } from '../domain/ResourcePorts';
import { type TabProcess } from '../domain/TabProcessItems';
import { ReadProjectConsumptionUseCase } from './ReadProjectConsumptionUseCase';

function tabOf(id: string, projectId: string): TaskTab {
  const title = TaskTabTitle.create(id);
  if (!title.ok) {
    throw title.error;
  }
  return TaskTab.create({ id, workspaceId: 'ws', projectId, title: title.value, index: 1, workspaceDirectory: projectId === 'proj' ? '/p' : '/q', branchName: null, isRootTab: true, tmuxSessionName: `bento_${id}`, portOffset: 0 });
}

const server = (pid: number, folder: string, changes: Partial<TabProcess> = {}): TabProcess => ({
  pid,
  startTime: pid,
  name: 'node',
  folder,
  memoryBytes: 100,
  ports: [3000 + pid],
  detached: true,
  usedBy: [],
  tree: [{ pid, startTime: pid }, { pid: pid + 1, startTime: pid }],
  launch: { argv: ['node', 's.js'], executable: '/usr/bin/node', folder, port: null },
  ...changes
});

const memory: TabMemory = { claude: 50, claudeTools: 30, browser: 7, commandTerminals: 2, commandTerminalCount: 1, terminal: 3, detached: 0, total: 62 };

const container = (name: string, image: string, changes: Partial<ContainerInfo> = {}) =>
  ({ name, image, state: 'running', workingDir: '/p', bindSources: [], memoryBytes: 200, ...changes }) as ContainerInfo;

interface Scenario {
  readonly servers?: [string, TabProcess[]][];
  readonly closed?: TabProcess[];
  readonly containers?: ContainerInfo[] | null;
  readonly scanFails?: boolean;
}

function setup({ servers = [], closed = [], containers = [], scanFails = false }: Scenario = {}) {
  const tabs = [tabOf('a', 'proj'), tabOf('o', 'other')];
  const memoryOfTabs = vi.fn(async (asked: ReadonlyArray<TabProcesses>, _options?: TabMemoryOptions) => new Map(asked.map((tab) => [tab.tabId, memory])));
  const snapshot: DockerSnapshot = containers === null ? { available: false } : { available: true, containers, volumes: [], images: [], buildCacheBytes: null };
  const useCase = new ReadProjectConsumptionUseCase({
    tabs: { findAll: async () => tabs } as unknown as TaskTabRepository,
    projects: { locate: async () => ({ name: 'boss', rootPath: '/p', sharedPaths: [], mainBranches: [] }) },
    scanner: { scan: async () => ({ ok: !scanFails, byTab: new Map(servers), closed, unidentified: [] }) },
    memory: { memoryOfTabs },
    views: { memoryOfViews: async () => new Map([['a', 40], ['o', 999]]) },
    inventory: { inventory: async () => ({ projectRoot: '/p', environments: [] }) },
    docker: { snapshot: async () => snapshot },
    directoryExists: async () => true,
    freeRamBytes: () => 4000,
    ramBytes: () => 16000
  });
  return { read: () => useCase.execute({ workspaceId: 'ws', projectId: 'proj' }), memoryOfTabs };
}

const lines = (parts: ReadonlyArray<{ label: string; bytes: number | null }>) => parts.map((part) => [part.label, part.bytes]);

describe('consumo do projeto', () => {
  it('sem servidor nenhum, mostra o que as abas do projeto usam; total é a soma das linhas', async () => {
    const result = await setup().read();
    expect(lines(result.parts)).toEqual([
      ['Claude', 20],
      ['MCPs e comandos do Claude', 30],
      ['Editor (telas das abas)', 40],
      ['Navegador', 7],
      ['Terminais', 5]
    ]);
    expect(result).toMatchObject({ totalBytes: 102, freeRamBytes: 4000, ramBytes: 16000, dockerAvailable: true });
  });

  it('servidor entra na linha dele e a árvore sai das abas; o de outro projeto não entra', async () => {
    const h = setup({
      servers: [['bento_a', [server(1, '/p/api')]], ['bento_o', [server(5, '/q')]]],
      closed: [server(8, '/p/web'), server(20, '/tmp/x'), server(30, '/p', { ports: [] })]
    });
    const result = await h.read();
    expect(lines(result.parts).slice(5)).toEqual([['Servidores', 200], ['Sobras de abas fechadas', 100]]);
    expect([...(h.memoryOfTabs.mock.calls[0]?.[1]?.excludedPids ?? [])].sort((a, b) => a - b)).toEqual([1, 2, 8, 9, 30, 31]);
  });

  it('teste rodando (porta sorteada) não é servidor: fica onde está', async () => {
    const h = setup({ servers: [['bento_a', [server(1, '/p', { ports: [42431] })]]] });
    expect((await h.read()).parts.some((part) => part.label === 'Servidores')).toBe(false);
    expect(h.memoryOfTabs.mock.calls[0]?.[1]?.excludedPids?.size).toBe(0);
  });

  it('containers ligados do projeto, pelo que são; o sem medida aparece assim mesmo', async () => {
    const result = await setup({
      containers: [
        container('boss-postgres', 'postgres:16'),
        container('boss-redis', 'bitnami/redis:7', { memoryBytes: null }),
        container('parado', 'nginx', { state: 'exited' }),
        container('alheio', 'mysql', { workingDir: '/outro' })
      ]
    }).read();
    expect(lines(result.parts).slice(5)).toEqual([['Banco · boss-postgres', 200], ['Cache · boss-redis', null]]);
    expect(result.totalBytes).toBe(302);
  });

  it('Docker fora do ar avisa; leitura de processos que falha não vira zero', async () => {
    expect((await setup({ containers: null }).read()).dockerAvailable).toBe(false);
    await expect(setup({ scanFails: true }).read()).rejects.toThrow('Não deu para ler o consumo');
  });
});
