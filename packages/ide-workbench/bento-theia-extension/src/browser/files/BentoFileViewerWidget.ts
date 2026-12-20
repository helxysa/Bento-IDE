import { BaseWidget } from '@theia/core/lib/browser/widgets/widget';
import { type Navigatable } from '@theia/core/lib/browser/navigatable-types';
import { type Message } from '@theia/core/shared/@lumino/messaging';
import type URI from '@theia/core/lib/common/uri';
import { type FileService } from '@theia/filesystem/lib/browser/file-service';

export interface FileViewerDeps {
  readonly files: FileService;
  readonly iconFor: (uri: URI) => string;
}

const RELOAD_DEBOUNCE_MS = 300;

/**
 * Base dos visualizadores de arquivo (PDF, imagem) como aba do editor: título e ícone do arquivo,
 * foco ao ativar e recarga quando o arquivo muda no disco.
 */
export abstract class BentoFileViewerWidget extends BaseWidget implements Navigatable {
  private reloadTimer: number | undefined;

  protected constructor(
    public readonly uri: URI,
    viewerId: string,
    deps: FileViewerDeps
  ) {
    super();
    this.id = `${viewerId}:${uri.toString()}`;
    this.title.label = uri.path.base;
    this.title.caption = uri.path.fsPath();
    this.title.iconClass = deps.iconFor(uri);
    this.title.closable = true;
    this.node.tabIndex = -1;
    this.toDispose.push(
      deps.files.onDidFilesChange((event) => {
        if (event.contains(this.uri)) {
          this.scheduleReload();
        }
      })
    );
    this.toDispose.push({ dispose: () => window.clearTimeout(this.reloadTimer) });
  }

  public abstract reload(): Promise<void>;

  public getResourceUri(): URI {
    return this.uri;
  }

  public createMoveToUri(resourceUri: URI): URI {
    return resourceUri;
  }

  protected override onActivateRequest(msg: Message): void {
    super.onActivateRequest(msg);
    this.node.focus();
  }

  private scheduleReload(): void {
    window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => void this.reload(), RELOAD_DEBOUNCE_MS);
  }
}
