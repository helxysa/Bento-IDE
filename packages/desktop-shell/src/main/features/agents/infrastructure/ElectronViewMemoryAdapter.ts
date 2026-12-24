import { type ViewMemoryProbe } from '@bento/core-domain';

export interface ViewProcess {
  readonly tabId: string;
  /** `webContents.getOSProcessId()` da view do Theia da aba. */
  readonly pid: number;
}

export interface ProcessMetric {
  readonly pid: number;
  /** `app.getAppMetrics()[n].memory.workingSetSize`, em KB. */
  readonly workingSetKb: number;
}

export interface ElectronViewMemoryDeps {
  readonly views: () => ReadonlyArray<ViewProcess>;
  readonly metrics: () => ReadonlyArray<ProcessMetric>;
}

/**
 * Memória da view do Theia de cada aba pelas APIs do Electron (sem `ps`): o pid do processo da
 * view e a métrica que o próprio Electron mantém. Aba sem view fica fora do mapa.
 */
export class ElectronViewMemoryAdapter implements ViewMemoryProbe {
  public constructor(private readonly deps: ElectronViewMemoryDeps) {}

  public memoryOfViews(): Promise<ReadonlyMap<string, number>> {
    const byPid = new Map(this.deps.metrics().map((metric) => [metric.pid, metric.workingSetKb * 1024]));
    const result = new Map<string, number>();
    for (const view of this.deps.views()) {
      const bytes = byPid.get(view.pid);
      if (bytes !== undefined) {
        result.set(view.tabId, bytes);
      }
    }
    return Promise.resolve(result);
  }
}
