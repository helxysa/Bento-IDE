export const DEFAULT_MAX_ACTIVE_VIEWS = 3;

export interface LruTouchDecision {
  readonly activeTabId: string;
  readonly mountedTabIds: ReadonlyArray<string>;
  readonly evictedTabId: string | null;
}

export class LruViewSlotPolicy {
  private readonly maxActiveViews: number;
  private readonly mountedOrder: string[] = [];

  public constructor(maxActiveViews: number = DEFAULT_MAX_ACTIVE_VIEWS) {
    if (maxActiveViews < 1) {
      throw new Error('maxActiveViews deve ser maior ou igual a 1.');
    }
    this.maxActiveViews = maxActiveViews;
  }

  public get limit(): number {
    return this.maxActiveViews;
  }

  public getMountedTabIds(): ReadonlyArray<string> {
    return [...this.mountedOrder];
  }

  public isMounted(tabId: string): boolean {
    return this.mountedOrder.includes(tabId);
  }

  public touch(tabId: string): LruTouchDecision {
    const existingIndex = this.mountedOrder.indexOf(tabId);
    if (existingIndex !== -1) {
      this.mountedOrder.splice(existingIndex, 1);
      this.mountedOrder.push(tabId);
      return {
        activeTabId: tabId,
        mountedTabIds: this.getMountedTabIds(),
        evictedTabId: null
      };
    }

    let evictedTabId: string | null = null;
    if (this.mountedOrder.length >= this.maxActiveViews) {
      evictedTabId = this.mountedOrder.shift() ?? null;
    }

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
