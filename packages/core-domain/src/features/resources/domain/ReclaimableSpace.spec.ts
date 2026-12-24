import { describe, expect, it } from 'vitest';
import { buildDockerResources, type LinkContext } from './ContainerLinking';
import { publishedPort } from './ContainerOwnership';
import { buildReclaimItems, sortReclaimItems } from './ReclaimableSpace';
import { type ReclaimItem, type ReclaimWorktree } from './ReclaimItem';
import { type ContainerInfo, type DockerSnapshot, type VolumeInfo } from './ResourcePorts';

const ROOT = '/p/app';
const context: LinkContext = {
  projectRoot: ROOT,
  environments: [
    { directory: ROOT, branchName: 'main', dirty: false, isRoot: true },
    { directory: `${ROOT}/worktrees/aba-3`, branchName: 'b3', dirty: false, isRoot: false },
    { directory: `${ROOT}/worktrees/aba-4`, branchName: 'b4', dirty: false, isRoot: false }
  ],
  missingDirectories: new Set([`${ROOT}/worktrees/velha`]),
  tabTitles: new Map([[`${ROOT}/worktrees/aba-3`, ['Login']]])
};

function container(name: string, workingDir: string | null, extra: Partial<ContainerInfo> = {}): ContainerInfo {
  return {
    name,
    image: 'postgres:16',
    imageId: 'sha256:aaaaaaaaaaaa1111',
    state: 'running',
    health: null,
    startedAt: null,
    restartCount: 0,
    ports: [],
    composeProject: 'app',
    service: 'db',
    workingDir,
    volumes: [],
    cpuPercent: null,
    memoryBytes: null,
    ...extra
  };
}

function volume(name: string, project: string, extra: Partial<VolumeInfo> = {}): VolumeInfo {
  return { name, composeProject: project, composeVolume: 'pgdata', sizeBytes: 100, inUse: true, ...extra };
}

const worktrees: ReclaimWorktree[] = [
  { directory: ROOT, label: '.', isRoot: true, tabTitles: ['Aba 1'], dirty: false, diskBytes: 5000 },
  { directory: `${ROOT}/worktrees/aba-3`, label: 'worktrees/aba-3', isRoot: false, tabTitles: ['Login'], dirty: false, diskBytes: 900 },
  { directory: `${ROOT}/worktrees/aba-4`, label: 'worktrees/aba-4', isRoot: false, tabTitles: [], dirty: false, diskBytes: 700 }
];

function snapshotOf(containers: ContainerInfo[], volumes: VolumeInfo[], extra: Partial<Extract<DockerSnapshot, { available: true }>> = {}): DockerSnapshot {
  return { available: true, containers, volumes, images: [], ...extra };
}

function itemsOf(snapshot: DockerSnapshot): ReclaimItem[] {
  const docker = buildDockerResources(snapshot, context);
  return buildReclaimItems(snapshot, context, { worktrees, projectVolumes: new Set(docker.volumes.map((item) => item.name)) });
}

describe('O que dá para liberar', () => {
  it('etiqueta Seguro, Confira e Em uso e ordena cada uma pelo tamanho', () => {
    const items = itemsOf(
      snapshotOf(
        [
          container('velho-db', `${ROOT}/worktrees/velha`, { state: 'exited', volumes: ['velha_cache'], sizeBytes: 30 }),
          container('aba4-db', `${ROOT}/worktrees/aba-4`, { state: 'exited', volumes: ['aba4_redis'] }),
          container('db', ROOT, { volumes: ['app_dados'] })
        ],
        [
          volume('velha_cache', 'velha', { composeVolume: 'cache', sizeBytes: 50 }),
          volume('aba4_redis', 'aba4', { composeVolume: 'redis', sizeBytes: 70 }),
          volume('app_dados', 'app', { composeVolume: 'dados', sizeBytes: 9000 }),
          volume('app_solto', 'app', { composeVolume: null, inUse: false, sizeBytes: 10 })
        ]
      )
    );
    expect(items.filter((item) => item.scope === 'project').map((item) => [item.tag, item.id])).toEqual([
      ['safe', 'volume:velha_cache'],
      ['safe', 'removed:worktrees/velha'],
      ['safe', 'volume:app_solto'],
      ['check', 'worktree:/p/app/worktrees/aba-4'],
      ['check', 'volume:aba4_redis'],
      ['in-use', 'volume:app_dados'],
      ['in-use', 'worktree:/p/app'],
      ['in-use', 'worktree:/p/app/worktrees/aba-3']
    ]);
    const parada = items.find((item) => item.id === 'volume:aba4_redis');
    expect(parada?.action).toEqual({ kind: 'remove-docker', containers: ['aba4-db'], volumes: ['aba4_redis'], images: [], buildCache: false });
    expect(items.find((item) => item.id === 'volume:app_dados')?.action).toBeNull();
  });

  it('duplicados viram um grupo com "manter só 1": fica o ligado, saem os parados', () => {
    const items = itemsOf(
      snapshotOf(
        [
          container('db', ROOT, { volumes: ['app_pgdata'] }),
          container('db3', `${ROOT}/worktrees/aba-3`, { state: 'exited', volumes: ['aba3_pgdata'], composeProject: 'aba3' }),
          container('db4', `${ROOT}/worktrees/aba-4`, { state: 'exited', volumes: ['aba4_pgdata'], composeProject: 'aba4' })
        ],
        [volume('app_pgdata', 'app'), volume('aba3_pgdata', 'aba3', { sizeBytes: 300 }), volume('aba4_pgdata', 'aba4')]
      )
    );
    const group = items.find((item) => item.id === 'duplicate:pgdata');
    expect(group).toMatchObject({ tag: 'check', title: 'pgdata ×3', sizeBytes: 500 });
    expect(group?.detail).toBe('raiz, Login, worktrees/aba-4 · manter só o de raiz');
    expect(group?.action).toEqual({ kind: 'remove-docker', containers: ['db3', 'db4'], volumes: ['aba3_pgdata', 'aba4_pgdata'], images: [], buildCache: false });
    expect(items.some((item) => item.id === 'volume:aba3_pgdata')).toBe(false);
  });

  it('container ligado de worktree que sumiu não sai: o detalhe pede para desligar antes', () => {
    const items = itemsOf(snapshotOf([container('velho', `${ROOT}/worktrees/velha`)], []));
    expect(items.find((item) => item.id === 'removed:worktrees/velha')).toMatchObject({ action: null, detail: 'velho; desligue 1 antes' });
  });

  it('limpeza geral: cache de build, container parado de fora e imagem sem nenhum container', () => {
    const items = itemsOf(
      snapshotOf([container('alheio', '/outro', { state: 'exited', sizeBytes: 20 }), container('db', ROOT)], [], {
        buildCacheBytes: 4000,
        images: [
          { reference: 'postgres:16', sizeBytes: 400, id: 'aaaaaaaaaaaa' },
          { reference: 'velha:1', sizeBytes: 800, id: 'bbbbbbbbbbbb' },
          { reference: 'velha:latest', sizeBytes: 800, id: 'bbbbbbbbbbbb' },
          { reference: '<none>:<none>', sizeBytes: 60, id: 'cccccccccccc' }
        ]
      })
    );
    expect(items.filter((item) => item.scope === 'machine').map((item) => [item.tag, item.id, item.action?.kind === 'remove-docker' ? item.action : null])).toEqual([
      ['safe', 'build-cache', { kind: 'remove-docker', containers: [], volumes: [], images: [], buildCache: true }],
      ['safe', 'image:bbbbbbbbbbbb', { kind: 'remove-docker', containers: [], volumes: [], images: ['velha:1', 'velha:latest'], buildCache: false }],
      ['safe', 'image:cccccccccccc', { kind: 'remove-docker', containers: [], volumes: [], images: ['cccccccccccc'], buildCache: false }],
      ['check', 'container:alheio', { kind: 'remove-docker', containers: ['alheio'], volumes: [], images: [], buildCache: false }]
    ]);
  });

  it('sem o id da imagem de algum container, não oferece apagar imagem nenhuma', () => {
    const snapshot = snapshotOf([container('db', ROOT, { imageId: undefined as unknown as string })], [], {
      images: [{ reference: 'velha:1', sizeBytes: 800, id: 'bbbbbbbbbbbb' }]
    });
    expect(itemsOf(snapshot).filter((item) => item.id.startsWith('image:'))).toEqual([]);
  });

  it('ordena tamanho desconhecido por último dentro da etiqueta', () => {
    const base = { scope: 'project' as const, title: '', detail: null, action: null, tag: 'safe' as const };
    const sorted = sortReclaimItems([
      { ...base, id: 'a', sizeBytes: null },
      { ...base, id: 'b', sizeBytes: 1 },
      { ...base, id: 'c', sizeBytes: 9, tag: 'in-use' }
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('Quem é de quem', () => {
  it('quem monta o código é da aba (com a porta); o resto é compartilhado', () => {
    const docker = buildDockerResources(
      snapshotOf(
        [
          container('backend', `${ROOT}/worktrees/aba-3`, { bindSources: [`${ROOT}/worktrees/aba-3/backend`], ports: ['3353→3000/tcp'] }),
          container('api', ROOT, { bindSources: [`${ROOT}/api`] }),
          container('db', ROOT, { state: 'exited' }),
          container('pg', ROOT)
        ],
        []
      ),
      context
    );
    const owners = new Map(docker.groups.flatMap((group) => group.containers).map((item) => [item.name, item.owner]));
    expect(owners.get('backend')).toBe('código da aba Login, porta 3353');
    expect(owners.get('api')).toBe('código da raiz');
    expect(owners.get('db')).toBe('compartilhado, parado');
    expect(owners.get('pg')).toBe('compartilhado, de pé');
    expect(publishedPort(['5432/tcp'])).toBeNull();
  });
});
