import type URI from '@theia/core/lib/common/uri';
import { inject, injectable } from '@theia/core/shared/inversify';
import { FileStatNode } from '@theia/filesystem/lib/browser';
import { FileNavigatorFilter } from '@theia/navigator/lib/browser/navigator-filter';
import { FileNavigatorPreferences } from '@theia/navigator/lib/common/navigator-preferences';
import { isShownInExplorer } from './explorerScope.js';

interface ExplorerBridge {
  scope(): Promise<ReadonlyArray<string> | null>;
  onChange(listener: () => void): () => void;
}

/** Explorador da aba: além do `files.exclude`, mostra só as pastas que o main disser (R78). */
@injectable()
export class BentoNavigatorFilter extends FileNavigatorFilter {
  private scope: ReadonlyArray<string> | null = null;
  private scopeRead: Promise<void> | undefined;
  /** Pastas fora do escopo que alguém mandou mostrar (reveal ou Ctrl+clique). */
  private readonly asked = new Set<string>();

  constructor(@inject(FileNavigatorPreferences) preferences: FileNavigatorPreferences) {
    super(preferences);
  }

  protected override async doInit(): Promise<void> {
    const bridge = (window as unknown as { bentoExplorer?: ExplorerBridge }).bentoExplorer;
    if (bridge) {
      this.scopeRead = this.readScope(bridge);
      bridge.onChange(() => void this.readScope(bridge));
      // Pastas compartilhadas mudam na janela do Bento: relê quando a pessoa volta para o IDE.
      window.addEventListener('focus', () => void this.readScope(bridge));
    }
    await super.doInit();
  }

  override async filter<T extends { id: string }>(items: T[] | PromiseLike<T[]>): Promise<T[]> {
    await this.scopeRead;
    return super.filter(Promise.resolve(items));
  }

  /** Libera a pasta escondida de `uri` (a do topo). Devolve se o explorador precisa ser relido. */
  async show(uri: URI): Promise<boolean> {
    await this.scopeRead;
    const relative = this.workspaceService.getWorkspaceRootUri(uri)?.relative(uri)?.toString();
    if (!relative || isShownInExplorer(relative, true, this.visibleFolders())) {
      return false;
    }
    this.asked.add(relative.split('/')[0] ?? relative);
    this.fireFilterChanged();
    return true;
  }

  private visibleFolders(): ReadonlyArray<string> | null {
    return this.scope ? [...this.scope, ...this.asked] : null;
  }

  protected override filterItem(item: { id: string }): boolean {
    if (!super.filterItem(item)) {
      return false;
    }
    if (!FileStatNode.is(item)) {
      return true;
    }
    const relative = this.workspaceService.getWorkspaceRootUri(item.uri)?.relative(item.uri)?.toString();
    return relative === undefined || isShownInExplorer(relative, item.fileStat.isDirectory, this.visibleFolders());
  }

  private async readScope(bridge: ExplorerBridge): Promise<void> {
    // Sem resposta, mostra tudo: esconder por engano seria pior.
    const next = await bridge.scope().catch(() => null);
    if (JSON.stringify(next) !== JSON.stringify(this.scope)) {
      this.scope = next;
      this.fireFilterChanged();
    }
  }
}
