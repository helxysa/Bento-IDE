import fs from 'node:fs';
import { type LruTouchDecision } from '@bento/core-domain';
import { LatestByKey } from './LatestByKey';
import { type BentoDiagnosticsLogger } from '../diagnostics';
import { type LruWebContentsViewPool } from './infrastructure/LruWebContentsViewPool';
import { type TheiaBackendProcessManager } from './infrastructure/TheiaBackendProcessManager';
import { loggerTimingSink, startTimer } from '../../shared/timing';

export interface TabViewActivatorDeps {
  readonly theiaBackend: TheiaBackendProcessManager;
  readonly viewPool: LruWebContentsViewPool;
  readonly logger?: Pick<BentoDiagnosticsLogger, 'warn'> & Partial<Pick<BentoDiagnosticsLogger, 'timing'>>;
}

/**
 * Põe a view de uma aba na tela. Vale o último pedido de troca (ou de esconder), não a última
 * resposta: preparar uma aba nova demora mais que voltar para uma já montada (R89).
 */
export class TabViewActivator {
  private readonly requests = new LatestByKey();
  private clickedAt = Date.now();

  public constructor(private readonly deps: TabViewActivatorDeps) {}

  /** Chamar ao receber o pedido, antes de qualquer espera. */
  public begin(): () => boolean {
    this.clickedAt = Date.now();
    return this.requests.begin('view');
  }

  public hideAll(): void {
    this.begin();
    this.deps.viewPool.hideAll();
  }

  public async activate(tabId: string, workspaceDirectory: string, lru: LruTouchDecision, isLatest: () => boolean): Promise<void> {
    if (!fs.existsSync(workspaceDirectory)) {
      this.deps.logger?.warn({
        scope: 'task-tabs-ipc',
        event: 'tab.workspace_dir_missing',
        message: `Pasta vinculada não encontrada no disco: "${workspaceDirectory}".`,
        details: { tabId, workspaceDirectory }
      });
    }
    // Só conta quando o backend subiu agora (já de pé, a espera é ~0).
    const backendReady = startTimer(loggerTimingSink(this.deps.logger, { 'theia.backend_ready': 20 }), 'theia.backend_ready');
    const baseUrl = await this.deps.theiaBackend.ensureStarted();
    backendReady();
    if (isLatest()) {
      this.deps.viewPool.activate(tabId, this.deps.theiaBackend.buildTabUrl(baseUrl, workspaceDirectory), lru, this.clickedAt);
    } else if (lru.evictedTabId) {
      // O LRU já contou esta aba: a despejada sai mesmo sem a troca.
      this.deps.viewPool.remove(lru.evictedTabId);
    }
  }
}
