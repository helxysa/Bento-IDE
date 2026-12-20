import type URI from '@theia/core/lib/common/uri';
import { BentoFileViewerWidget, type FileViewerDeps } from '../files/BentoFileViewerWidget.js';
import { localFileUrl } from '../files/localFileUrl.js';
import { looksLikePdf, PDF_HEADER_WINDOW, type PdfProblem, pdfProblemMessage } from './pdfSource.js';

export const BENTO_PDF_VIEWER_ID = 'bento-pdf-viewer';

/**
 * PDF como aba do editor, no visualizador nativo do Chromium (zoom, busca, páginas): zero
 * dependência. O arquivo vem em streaming pelo `/file` do backend do Theia, então um PDF grande
 * não é lido inteiro no renderer; aqui só se confere o primeiro KB (existe? é PDF?).
 * Recarrega quando o arquivo muda no disco.
 */
export class BentoPdfViewerWidget extends BentoFileViewerWidget {
  private readonly frameHost: HTMLDivElement;
  private checkToken = 0;

  public constructor(
    uri: URI,
    private readonly deps: FileViewerDeps
  ) {
    super(uri, BENTO_PDF_VIEWER_ID, deps);
    this.addClass('bento-pdf');
    this.frameHost = document.createElement('div');
    this.frameHost.className = 'bento-pdf-host';
    this.node.appendChild(this.frameHost);
    void this.reload();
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
    frame.src = localFileUrl(this.uri.toString());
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
