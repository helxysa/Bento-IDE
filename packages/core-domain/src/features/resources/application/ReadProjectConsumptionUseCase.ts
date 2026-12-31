import { type TabProjectLocator, type TaskTab, type TaskTabRepository } from '../../task-tabs';
import { classifyContainer, type LinkContext } from '../domain/ContainerLinking';
import { isInsideDirectory } from '../domain/directoryPaths';
import { directoriesOfTabs, missingDirectories, sumParts } from './GetProjectResourcesUseCase';
import { type ServersRequest } from './ListServersUseCase';
import { type ContainerInfo, type DirectoryExists, type DockerGateway, type EnvironmentInventoryGateway, type TabMemory, type TabMemoryGateway } from '../domain/ResourcePorts';
import { isTemporaryServer } from '../domain/RelaunchRecipe';
import { type TabProcess, type TabProcessFindings } from '../domain/TabProcessItems';
import { type TabProcessScanGateway } from './TabLeftoversUseCases';

export interface ConsumptionPartDto {
  readonly key: string;
  readonly label: string;
  /** Nulo: está ligado, mas não deu para medir. */
  readonly bytes: number | null;
}

export interface ConsumptionDto {
  /** Só as partes que existem, na ordem da tela. */
  readonly parts: ReadonlyArray<ConsumptionPartDto>;
  readonly totalBytes: number;
  readonly freeRamBytes: number;
  readonly ramBytes: number;
  /** Falso: os containers ficaram de fora da conta. */
  readonly dockerAvailable: boolean;
}

export type ConsumptionRequest = Pick<ServersRequest, 'workspaceId' | 'projectId'>;

export interface ProjectConsumptionDependencies {
  readonly tabs: TaskTabRepository;
  readonly projects: TabProjectLocator;
  readonly scanner: TabProcessScanGateway;
  readonly memory: TabMemoryGateway;
  /** Tela do editor de cada aba, por id. */
  readonly views: { memoryOfViews(): Promise<ReadonlyMap<string, number>> };
  readonly inventory: EnvironmentInventoryGateway;
  readonly docker: Pick<DockerGateway, 'snapshot'>;
  readonly directoryExists: DirectoryExists;
  readonly freeRamBytes: () => number;
  readonly ramBytes: () => number;
}

/** Imagens que a tela chama pelo que são. */
const IMAGE_KINDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/postgres|mysql|mariadb|mongo|postgis/, 'Banco'],
  [/redis|valkey|memcached/, 'Cache']
];

function containerPart({ name, image, memoryBytes }: ContainerInfo): ConsumptionPartDto {
  const repository = image.split('/').at(-1)?.split(':')[0] ?? image;
  const kind = IMAGE_KINDS.find(([pattern]) => pattern.test(repository))?.[1] ?? 'Container';
  return { key: `container:${name}`, label: `${kind} · ${name}`, bytes: memoryBytes };
}

/** Do projeto: de aba dele, ou rodando dentro da pasta dele. Servidor é o que escuta numa porta fixa. */
function serversOf(found: TabProcessFindings, sessions: ReadonlySet<string>, root: string) {
  const inside = (item: TabProcess) => isInsideDirectory(item.folder, root);
  const open = [...found.byTab].flatMap(([session, items]) => items.filter((item) => sessions.has(session) || inside(item)));
  const loose = [...found.closed, ...found.unidentified].filter(inside);
  const listening = (item: TabProcess) => item.ports.length > 0 && !isTemporaryServer(item.ports, item.launch.port, item.launch.argv);
  return { servers: [...open, ...loose].filter(listening), leftovers: loose.filter((item) => !listening(item)) };
}

const bytesOf = (items: ReadonlyArray<TabProcess>) => items.reduce((total, item) => total + item.memoryBytes, 0);

/**
 * Quanto o projeto está usando de RAM, por parte: abas (Claude, o que ele roda, editor, navegador,
 * terminais), servidores e containers. Cada processo entra numa linha só. O que é comum a todos os
 * projetos (o próprio Bento) fica de fora.
 */
export class ReadProjectConsumptionUseCase {
  public constructor(private readonly deps: ProjectConsumptionDependencies) {}

  public async execute({ workspaceId, projectId }: ConsumptionRequest): Promise<ConsumptionDto> {
    const project = await this.deps.projects.locate(workspaceId, projectId);
    const all = await this.deps.tabs.findAll();
    const tabs = all.filter((tab) => tab.workspaceId === workspaceId && tab.projectId === projectId);
    if (!project) {
      throw new Error('Não deu para ler o consumo.');
    }
    // O Docker é o mais lento: não espera a leitura dos processos.
    const [processes, containers] = await Promise.all([this.processesOf(all, tabs, project.rootPath), this.containersOf(project.rootPath, tabs)]);
    const { servers, leftovers, memory, views } = processes;
    const parts: ConsumptionPartDto[] = [
      ...[
        ...tabParts(tabs, memory, views),
        { key: 'servers', label: 'Servidores', bytes: bytesOf(servers) },
        { key: 'leftovers', label: 'Sobras de abas fechadas', bytes: bytesOf(leftovers) }
      ].filter((part) => part.bytes > 0),
      ...(containers ?? []).map(containerPart)
    ];
    return {
      parts,
      totalBytes: parts.reduce((total, part) => total + (part.bytes ?? 0), 0),
      freeRamBytes: this.deps.freeRamBytes(),
      ramBytes: this.deps.ramBytes(),
      dockerAvailable: containers !== null
    };
  }

  private async processesOf(all: ReadonlyArray<TaskTab>, tabs: ReadonlyArray<TaskTab>, root: string) {
    const found = await this.deps.scanner.scan(all.map((tab) => tab.tmuxSessionName));
    if (!found.ok) {
      throw new Error('Não deu para ler o consumo.');
    }
    const { servers, leftovers } = serversOf(found, new Set(tabs.map((tab) => tab.tmuxSessionName)), root);
    const excludedPids = new Set([...servers, ...leftovers].flatMap((item) => item.tree.map((member) => member.pid)));
    const [memory, views] = await Promise.all([
      this.deps.memory.memoryOfTabs(tabs.map((tab) => ({ tabId: tab.id, tabSessionName: tab.tmuxSessionName })), { excludedPids, strict: true }),
      this.deps.views.memoryOfViews()
    ]);
    return { servers, leftovers, memory, views };
  }

  /** Ligados e do projeto; nulo se o Docker não respondeu. */
  private async containersOf(root: string, tabs: ReadonlyArray<TaskTab>): Promise<ContainerInfo[] | null> {
    const snapshot = await this.deps.docker.snapshot({ stats: true, containersOnly: true });
    if (!snapshot.available) {
      return null;
    }
    const running = snapshot.containers.filter((item) => item.state === 'running');
    if (running.length === 0) {
      return [];
    }
    const inventory = await this.deps.inventory.inventory(root, directoriesOfTabs(tabs));
    const context: LinkContext = {
      projectRoot: inventory.projectRoot,
      environments: inventory.environments,
      missingDirectories: await missingDirectories(snapshot, this.deps.directoryExists)
    };
    return running.filter((item) => classifyContainer(item, context).kind !== 'outside');
  }
}

function tabParts(tabs: ReadonlyArray<TaskTab>, memory: ReadonlyMap<string, TabMemory>, views: ReadonlyMap<string, number>) {
  const sum = sumParts(tabs.map((tab) => memory.get(tab.id)));
  const claudeTools = sum.claudeTools ?? 0;
  return [
    { key: 'claude', label: 'Claude', bytes: sum.claude - claudeTools },
    { key: 'claudeTools', label: 'MCPs e comandos do Claude', bytes: claudeTools },
    { key: 'editor', label: 'Editor (telas das abas)', bytes: tabs.reduce((total, tab) => total + (views.get(tab.id) ?? 0), 0) },
    { key: 'browser', label: 'Navegador', bytes: sum.browser },
    { key: 'terminals', label: 'Terminais', bytes: sum.terminal + sum.commandTerminals },
    { key: 'detached', label: 'Processos soltos', bytes: sum.detached }
  ];
}
