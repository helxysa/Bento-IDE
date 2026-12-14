import { type ChangedFileDto } from '../../../../shared/contracts/changed-files-ipc';
import { type SessionScope } from './SessionChangedFiles';

export const CHANGED_FILES_INTERVAL_MS = 2000;

export interface ChangedFilesTarget extends SessionScope {
  readonly tabId: string;
}

export interface ChangedFilesFeedDeps {
  /** Aba à vista (só ela é lida); null sem aba ativa. */
  readonly activeTarget: () => Promise<ChangedFilesTarget | null>;
  readonly scan: (scope: SessionScope) => Promise<ChangedFileDto[]>;
  readonly publish: (tabId: string, files: ReadonlyArray<ChangedFileDto>) => void;
}

/**
 * Manda para o Code da aba ativa a lista de arquivos alterados, a cada 2 s. Manda mesmo sem
 * mudança: uma view recarregada recebe a lista no próximo ciclo. Um ciclo não começa antes do
 * anterior terminar.
 */
export class ChangedFilesFeed {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  public constructor(private readonly deps: ChangedFilesFeedDeps) {}

  public start(intervalMs: number = CHANGED_FILES_INTERVAL_MS): void {
    this.stop();
    this.timer = setInterval(() => void this.tick(), intervalMs);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async tick(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      const target = await this.deps.activeTarget();
      if (target) {
        this.deps.publish(target.tabId, await this.deps.scan(target));
      }
    } catch {
      // Falha de leitura (git, disco) só pula este ciclo.
    } finally {
      this.running = false;
    }
  }
}
