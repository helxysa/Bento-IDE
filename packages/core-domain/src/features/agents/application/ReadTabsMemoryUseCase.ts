import { type TabMemoryGateway } from '../../resources';
import { type TaskTabRepository } from '../../task-tabs';
import { type ViewMemoryProbe } from '../domain/ViewMemoryProbe';
import { type TabMemoryDto, type TabsMemoryDto } from './AgentsDto';

/** A leitura vale por 10 s: a Central pede no ritmo dela e duas telas abertas não leem em dobro. */
export const TAB_MEMORY_TTL_MS = 10_000;

export interface ReadTabsMemoryOptions {
  readonly ttlMs?: number;
  readonly now?: () => number;
}

export interface TabMemorySources {
  /** Sessões tmux e navegador de todas as abas numa leitura só (o mesmo da tela Recursos). */
  readonly processes: TabMemoryGateway;
  readonly views: ViewMemoryProbe;
}

/**
 * Memória de cada aba para a Central de Agentes (R70): uma leitura para todas as abas, agrupada
 * pelo nome tmux (duas abas podem dividir a pasta), guardada por `TAB_MEMORY_TTL_MS`. Chamada junta
 * com uma leitura em andamento espera a mesma.
 */
export class ReadTabsMemoryUseCase {
  private cached: { readonly at: number; readonly value: TabsMemoryDto } | null = null;
  private pending: Promise<TabsMemoryDto> | null = null;

  public constructor(
    private readonly tabs: TaskTabRepository,
    private readonly sources: TabMemorySources,
    private readonly options: ReadTabsMemoryOptions = {}
  ) {}

  public execute(): Promise<TabsMemoryDto> {
    if (this.cached && this.now() - this.cached.at < (this.options.ttlMs ?? TAB_MEMORY_TTL_MS)) {
      return Promise.resolve(this.cached.value);
    }
    this.pending ??= this.read().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async read(): Promise<TabsMemoryDto> {
    const tabs = await this.tabs.findAll();
    const [processes, views] = await Promise.all([
      this.sources.processes.memoryOfTabs(tabs.map((tab) => ({ tabId: tab.id, tabSessionName: tab.tmuxSessionName }))),
      this.sources.views.memoryOfViews().catch(() => new Map<string, number>())
    ]);
    const result: TabsMemoryDto = {
      generatedAt: new Date(this.now()).toISOString(),
      tabs: tabs.flatMap((tab): TabMemoryDto[] => {
        const parts = processes.get(tab.id);
        const view = views.get(tab.id) ?? null;
        return parts ? [{ tabId: tab.id, ...parts, view, all: parts.total + (view ?? 0) }] : [];
      })
    };
    this.cached = { at: this.now(), value: result };
    return result;
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }
}
