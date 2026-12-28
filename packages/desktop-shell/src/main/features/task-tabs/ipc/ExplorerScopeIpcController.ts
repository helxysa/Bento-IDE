import { realpath } from 'node:fs/promises';
import { ipcMain } from 'electron';
import { explorerScope, type TabProjectLocator, type TaskTabRepository } from '@bento/core-domain';
import { EXPLORER_SCOPE_IPC_CHANNELS } from '../../../../shared/contracts/explorer-scope-ipc';

export interface ExplorerScopeDeps {
  readonly tabIdForWebContents: (webContentsId: number) => string | null;
  readonly tabs: Pick<TaskTabRepository, 'findById'>;
  readonly projects: TabProjectLocator;
}

/** Responde à view do Theia quais pastas o explorador dela mostra; a aba vem sempre do remetente. */
export class ExplorerScopeIpcController {
  public constructor(private readonly deps: ExplorerScopeDeps) {}

  public register(): void {
    ipcMain.handle(EXPLORER_SCOPE_IPC_CHANNELS.GET, (event) => this.scopeOf(event.sender.id));
  }

  public async scopeOf(webContentsId: number): Promise<ReadonlyArray<string> | null> {
    const tabId = this.deps.tabIdForWebContents(webContentsId);
    const tab = tabId ? await this.deps.tabs.findById(tabId) : null;
    if (!tab) {
      return null;
    }
    const project = await this.deps.projects.locate(tab.workspaceId, tab.projectId);
    // As worktrees são gravadas pelo caminho real; a pasta do projeto pode ser um symlink.
    const real = await realpath(tab.workspaceDirectory).catch(() => tab.workspaceDirectory);
    const { isRootTab, repositories, checkouts } = tab;
    return explorerScope({ isRootTab, repositories, checkouts, workspaceDirectory: real }, project?.sharedPaths ?? []);
  }
}
