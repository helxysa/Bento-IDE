import { removableDirectoriesOf, type LeftoverChoice, type TabProjectLocator, type TaskTab, type TaskTabRepository } from '../../task-tabs';
import { type SeenServerStore } from '../domain/ServerPorts';
import { type LeftoverTickets, type StoppableProcess } from '../domain/LeftoverTickets';
import { type TabProcess, type TabProcessFindings } from '../domain/TabProcessItems';

export interface TabProcessScanGateway {
  scan(openTabSessions: ReadonlyArray<string>): Promise<TabProcessFindings & { readonly ok: boolean }>;
}

export interface ProcessStopGateway {
  /** Encerra o que ainda for o mesmo processo; devolve o nome do que não saiu. */
  stop(processes: ReadonlyArray<StoppableProcess>): Promise<ReadonlyArray<string>>;
}

export interface TabLeftoverDto {
  readonly pid: number;
  readonly name: string;
  readonly ports: ReadonlyArray<number>;
  /** Relativa à pasta do projeto. */
  readonly folder: string;
  readonly memoryBytes: number;
  /** Preso à sessão da aba: para junto com ela, sem escolha. */
  readonly attached: boolean;
  /** Nomes das outras abas que usam. */
  readonly usedBy: ReadonlyArray<string>;
  /** A pasta dele é de uma worktree que o fechamento apaga. */
  readonly folderRemoved: boolean;
}

export interface TabLeftoversDto {
  /** Falso: não deu para conferir. */
  readonly ok: boolean;
  readonly ticket: string;
  readonly items: ReadonlyArray<TabLeftoverDto>;
}

const SCAN_TIMEOUT_MS = 3000;
const UNKNOWN: TabLeftoversDto = { ok: false, ticket: '', items: [] };

interface Surroundings {
  readonly tabs: ReadonlyArray<TaskTab>;
  readonly root: string;
  readonly removable: ReadonlyArray<string>;
}

const isInside = (folder: string, directory: string) => folder === directory || folder.startsWith(`${directory}/`);

function toDto(item: TabProcess, { tabs, root, removable }: Surroundings): TabLeftoverDto {
  const relative = item.folder === root ? '.' : item.folder.startsWith(`${root}/`) ? item.folder.slice(root.length + 1) : item.folder;
  return {
    pid: item.pid,
    name: item.name,
    ports: item.ports,
    folder: relative,
    memoryBytes: item.memoryBytes,
    attached: !item.detached,
    usedBy: item.usedBy.map((session) => tabs.find((tab) => tab.tmuxSessionName === session)?.title.value ?? session),
    folderRemoved: removable.some((directory) => isInside(item.folder, directory))
  };
}

/** O que a aba deixou rodando, para a pessoa decidir antes de fechar. */
export class ListTabLeftoversUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly scanner: TabProcessScanGateway,
    private readonly projects: TabProjectLocator,
    private readonly tickets: LeftoverTickets
  ) {}

  public async execute(tabId: string): Promise<TabLeftoversDto> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<TabLeftoversDto>((resolve) => {
      timer = setTimeout(() => resolve(UNKNOWN), SCAN_TIMEOUT_MS);
    });
    try {
      return await Promise.race([this.read(tabId), late]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async read(tabId: string): Promise<TabLeftoversDto> {
    const tabs = await this.repository.findAll();
    const tab = tabs.find((item) => item.id === tabId);
    if (!tab) {
      return UNKNOWN;
    }
    const found = await this.scanner.scan(tabs.map((item) => item.tmuxSessionName));
    if (!found.ok) {
      return UNKNOWN;
    }
    const items = found.byTab.get(tab.tmuxSessionName) ?? [];
    const project = await this.projects.locate(tab.workspaceId, tab.projectId);
    const around = { tabs, root: project?.rootPath ?? '', removable: removableDirectoriesOf(tab, tabs) };
    return { ok: true, ticket: this.tickets.issue(items), items: items.map((item) => toDto(item, around)) };
  }
}

export interface StopResult {
  /** O ticket venceu: nada foi desligado. */
  readonly expired: boolean;
  /** Nome do que não saiu. */
  readonly failed: ReadonlyArray<string>;
}

/** Desliga o que a pessoa marcou na lista (no fechamento da aba ou no painel). */
export class StopTabLeftoversUseCase {
  public constructor(
    private readonly tickets: LeftoverTickets,
    private readonly stopper: ProcessStopGateway,
    private readonly report: (names: ReadonlyArray<string>) => void = () => undefined,
    /** O que a pessoa mandou manter conta como visto. */
    private readonly seen?: SeenServerStore
  ) {}

  public async execute({ ticket, pids }: LeftoverChoice): Promise<StopResult> {
    const expired = !this.tickets.has(ticket);
    const kept = this.tickets.keptBy(ticket, pids);
    const processes = this.tickets.take(ticket, pids);
    if (kept.length > 0) {
      await this.seen?.mark(kept).catch(() => undefined);
    }
    if (processes.length === 0) {
      return { expired, failed: [] };
    }
    const failed = await this.stopper.stop(processes).catch(() => [...new Set(processes.map((item) => item.name))]);
    if (failed.length > 0) {
      this.report(failed);
    }
    return { expired, failed };
  }
}
