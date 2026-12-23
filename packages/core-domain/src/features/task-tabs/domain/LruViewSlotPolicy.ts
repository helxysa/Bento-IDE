/** Views do Theia vivas ao mesmo tempo: voltar a uma delas é instantâneo, sem recarregar a IDE. */
export const DEFAULT_MAX_ACTIVE_VIEWS = 6;
/** Teto com memória apertada (abaixo de 3 GB disponíveis; cada view do Theia custa ~150-250 MB). */
export const TIGHT_MEMORY_MAX_ACTIVE_VIEWS = 4;
/** Teto com pouca memória (abaixo de 1,5 GB disponíveis). */
export const LOW_MEMORY_MAX_ACTIVE_VIEWS = 2;

const GB = 1024 ** 3;

/** Views quentes em degraus pela memória disponível: 6, 4 (abaixo de 3 GB) e 2 (abaixo de 1,5 GB). */
export function viewLimitForAvailableMemory(availableBytes: number): number {
  if (availableBytes < 1.5 * GB) {
    return LOW_MEMORY_MAX_ACTIVE_VIEWS;
  }
  return availableBytes < 3 * GB ? TIGHT_MEMORY_MAX_ACTIVE_VIEWS : DEFAULT_MAX_ACTIVE_VIEWS;
}

export interface LruTouchDecision {
  readonly activeTabId: string;
  readonly mountedTabIds: ReadonlyArray<string>;
  readonly evictedTabId: string | null;
}

export class LruViewSlotPolicy {
  private readonly maxActiveViews: number;
  private readonly mountedOrder: string[] = [];

  /**
   * `currentLimit`: teto do momento (ex.: menor com pouca memória), nunca acima de `maxActiveViews`.
   * Acima do teto, cada troca de aba hiberna a view mais antiga (uma por vez).
   */
  public constructor(
    maxActiveViews: number = DEFAULT_MAX_ACTIVE_VIEWS,
    private readonly currentLimit: () => number = () => maxActiveViews
  ) {
    if (maxActiveViews < 1) {
      throw new Error('maxActiveViews deve ser maior ou igual a 1.');
    }
    this.maxActiveViews = maxActiveViews;
  }

  public get limit(): number {
    return Math.min(this.maxActiveViews, Math.max(1, Math.floor(this.currentLimit())));
  }

  public getMountedTabIds(): ReadonlyArray<string> {
    return [...this.mountedOrder];
  }

  public isMounted(tabId: string): boolean {
    return this.mountedOrder.includes(tabId);
  }

  public touch(tabId: string): LruTouchDecision {
    const limit = this.limit;
    const existingIndex = this.mountedOrder.indexOf(tabId);
    if (existingIndex !== -1) {
      this.mountedOrder.splice(existingIndex, 1);
    }
    // A aba tocada nunca sai: ela entra no fim depois do despejo.
    const evictedTabId = this.mountedOrder.length >= limit ? (this.mountedOrder.shift() ?? null) : null;
    this.mountedOrder.push(tabId);
    return {
      activeTabId: tabId,
      mountedTabIds: this.getMountedTabIds(),
      evictedTabId
    };
  }

  public remove(tabId: string): ReadonlyArray<string> {
    const index = this.mountedOrder.indexOf(tabId);
    if (index !== -1) {
      this.mountedOrder.splice(index, 1);
    }
    return this.getMountedTabIds();
  }
}
