import { BaseWidget } from '@theia/core/lib/browser/widgets/widget';
import { type Navigatable } from '@theia/core/lib/browser/navigatable-types';
import { type Message } from '@theia/core/shared/@lumino/messaging';
import type URI from '@theia/core/lib/common/uri';
import { type FileService } from '@theia/filesystem/lib/browser/file-service';
import { looksLikePdf, PDF_HEADER_WINDOW, type PdfProblem, pdfProblemMessage, pdfSourceUrl } from './pdfSource.js';

export const BENTO_PDF_VIEWER_ID = 'bento-pdf-viewer';

export interface PdfViewerDeps {
  readonly files: FileService;
  readonly iconFor: (uri: URI) => string;
}

const RELOAD_DEBOUNCE_MS = 300;

/**
 * PDF como aba do editor, no visualizador nativo do Chromium (zoom, busca, páginas): zero
 * dependência. O arquivo vem em streaming pelo `/file` do backend do Theia, então um PDF grande
 * não é lido inteiro no renderer; aqui só se confere o primeiro KB (existe? é PDF?).
 * Recarrega quando o arquivo muda no disco.
 */
export class BentoPdfViewerWidget extends BaseWidget implements Navigatable {
  private readonly frameHost: HTMLDivElement;
  private reloadTimer: number | undefined;
  private checkToken = 0;

  public constructor(
    public readonly uri: URI,
    private readonly deps: PdfViewerDeps
  ) {
    super();
    this.id = `${BENTO_PDF_VIEWER_ID}:${uri.toString()}`;
    this.title.label = uri.path.base;
    this.title.caption = uri.path.fsPath();
    this.title.iconClass = deps.iconFor(uri);
    this.title.closable = true;
    this.addClass('bento-pdf');
    this.node.tabIndex = -1;
    this.frameHost = document.createElement('div');
    this.frameHost.className = 'bento-pdf-host';
    this.node.appendChild(this.frameHost);
    this.toDispose.push(
      deps.files.onDidFilesChange((event) => {
        if (event.contains(this.uri)) {
          this.scheduleReload();
        }
      })
    );
    this.toDispose.push({ dispose: () => window.clearTimeout(this.reloadTimer) });
    void this.reload();
  }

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

  /** Confere o arquivo e troca o iframe (um novo iframe revalida no servidor: `max-age=0`). */
  public async reload(): Promise<void> {
    const token = ++this.checkToken;
    const problem = await this.check();
    if (token !== this.checkToken || this.isDisposed) {
      return;
    }
    this.frameHost.replaceChildren(problem ? this.errorNode(problem) : this.frameNode());
  }

  private async check(): Promise<PdfProblem | undefined> {
    const stat = await this.deps.files.resolve(this.uri).catch(() => undefined);
    if (!stat) {
      return 'missing';
    }
    if (stat.isDirectory) {
      return 'directory';
    }
    try {
      const head = await this.deps.files.readFile(this.uri, { position: 0, length: PDF_HEADER_WINDOW });
      return looksLikePdf(head.value.buffer) ? undefined : 'not-pdf';
    } catch {
      return 'unreadable';
    }
  }

  private frameNode(): HTMLIFrameElement {
    const frame = document.createElement('iframe');
    frame.className = 'bento-pdf-frame';
    frame.title = this.uri.path.base;
    frame.src = pdfSourceUrl(this.uri.toString());
    return frame;
  }

  private errorNode(problem: PdfProblem): HTMLParagraphElement {
    const message = document.createElement('p');
    message.className = 'bento-pdf-error';
    message.setAttribute('role', 'alert');
    message.textContent = pdfProblemMessage(problem, this.uri.path.base);
    return message;
  }
}
