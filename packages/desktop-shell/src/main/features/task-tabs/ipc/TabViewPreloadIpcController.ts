import { z } from 'zod';
import { type PreloadTabViewUseCase } from '@bento/core-domain';
import { TASK_TAB_IPC_CHANNELS } from '../../../../shared/contracts/task-tabs-ipc';
import { type BentoDiagnosticsLogger } from '../../diagnostics';
import { LatestByKey } from '../LatestByKey';
import { registerIpcHandler } from '../../../shared/ipcRespond';

const preloadSchema = z.object({
  projectId: z.string().min(1).max(200),
  preferredTabId: z.string().min(1).max(200).optional(),
  exact: z.boolean().optional()
});

export interface TabViewPreloadDeps {
  readonly preloadTabView: Pick<PreloadTabViewUseCase, 'execute'>;
  /** Backend do Theia (sobe junto com o app; aqui só espera ficar pronto). */
  readonly theiaBackend: { ensureStarted(): Promise<string>; buildTabUrl(baseUrl: string, workspaceDirectory: string): string };
  readonly viewPool: {
    readonly generation: number;
    canPreload(): boolean;
    hasView(tabId: string): boolean;
    preload(tabId: string, targetUrl: string): boolean;
  };
  /** Memória sobrando (fora dos degraus apertados do LRU): pré-carga nunca com memória apertada. */
  readonly memoryAllowsPreload: () => boolean;
  readonly logger?: Pick<BentoDiagnosticsLogger, 'error'>;
}

/**
 * Pré-carga da view antes do clique (tela de Workspaces e hover num workspace ou numa aba). Devolve se
 * começou a carregar; nunca muda a aba ativa nem o LRU, e no máximo 1 por vez. Vale o último pedido, e
 * uma troca ou fechamento de aba durante a espera a cancela.
 */
export class TabViewPreloadIpcController {
  private readonly requests = new LatestByKey();

  public constructor(private readonly deps: TabViewPreloadDeps) {}

  public register(): void {
    registerIpcHandler(TASK_TAB_IPC_CHANNELS.PRELOAD_VIEW, async (payload) => ({ ok: true, data: await this.preload(payload) }), {
      fallbackMessage: 'Erro ao pré-carregar a aba.',
      onError: (message, error) => this.deps.logger?.error({ scope: 'task-tabs-ipc', event: 'view.preload_failed', message, error })
    });
  }

  public async preload(payload: unknown): Promise<boolean> {
    const { projectId, preferredTabId, exact } = preloadSchema.parse(payload);
    const isLatest = this.requests.begin('preload');
    const { viewPool } = this.deps;
    // Antes do use case: ele cria a sessão tmux da aba, que sobraria à toa se o pool recusasse.
    if (!this.deps.memoryAllowsPreload() || !viewPool.canPreload()) {
      return false;
    }
    const generation = viewPool.generation;
    const tab = await this.deps.preloadTabView.execute({ projectId, preferredTabId, exact, isWarm: (id) => viewPool.hasView(id) });
    if (!tab) {
      return false;
    }
    const baseUrl = await this.deps.theiaBackend.ensureStarted();
    if (!isLatest() || generation !== viewPool.generation) {
      return false;
    }
    return viewPool.preload(tab.id, this.deps.theiaBackend.buildTabUrl(baseUrl, tab.workspaceDirectory));
  }
}
