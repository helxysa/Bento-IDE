import { type TaskTabDto } from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/ipc-response';

export interface BootstrapProjectTabsDeps {
  readonly list: () => Promise<IpcResponse<ReadonlyArray<TaskTabDto>>>;
  readonly setTabs: (tabs: ReadonlyArray<TaskTabDto>) => void;
  readonly setActiveTabId: (tabId: string | null) => void;
  readonly setError: (message: string | null) => void;
  readonly openNewTab: () => Promise<void>;
  readonly switchTab: (tabId: string) => Promise<void>;
  readonly isCancelled: () => boolean;
  /** Tira o "Iniciando": chamado assim que a barra tem as abas, antes da troca terminar. */
  readonly finish: () => void;
}

/**
 * Abre as abas do projeto. A barra e a aba escolhida aparecem logo que a lista chega; a troca
 * (subir a view, a sessão tmux) segue por trás, sem prender a tela em "Iniciando".
 */
export async function bootstrapProjectTabs(deps: BootstrapProjectTabsDeps, rememberedActiveId: string | null): Promise<void> {
  const listResponse = await deps.list();
  if (deps.isCancelled()) {
    return;
  }
  if (!listResponse.ok) {
    deps.setError(listResponse.error.message);
    deps.finish();
    return;
  }
  if (listResponse.data.length === 0) {
    await deps.openNewTab();
    deps.finish();
    return;
  }
  deps.setTabs(listResponse.data);
  const preferred =
    listResponse.data.find((tab) => tab.id === rememberedActiveId) ??
    listResponse.data.find((tab) => tab.status === 'active') ??
    listResponse.data[0];
  if (preferred) {
    deps.setActiveTabId(preferred.id);
  }
  deps.finish();
  if (preferred) {
    await deps.switchTab(preferred.id);
  }
}
