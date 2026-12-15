import { type BaseWidget } from '@theia/core/lib/browser/widgets/widget';
import type URI from '@theia/core/lib/common/uri';
import { BentoFileViewerWidget, type FileViewerDeps } from '../files/BentoFileViewerWidget.js';
import { localFileUrl } from '../files/localFileUrl.js';
import { IMAGE_MAX_BYTES, type ImageProblem, imageProblemMessage, isSvgPath } from './imageSource.js';
import { fitScale, stepZoom, zoomLabel } from './imageZoom.js';

export const BENTO_IMAGE_VIEWER_ID = 'bento-image-viewer';

export interface ImageViewerDeps extends FileViewerDeps {  /** SVG: abre o mesmo arquivo no editor de texto. */
  readonly openAsText: (uri: URI) => void;
}

/**
 * Imagem como aba do editor: ajustar à tela, zoom (botões e Ctrl+roda) e tamanho real. O arquivo
 * vem do `/file` do backend sem cache (recarrega quando muda no disco); passou do limite, mostra
 * o aviso em vez de decodificar. SVG em `<img>`: script dele não roda.
 */
export class BentoImageViewerWidget extends BentoFileViewerWidget {
  private readonly viewport = document.createElement('div');
  private readonly image = document.createElement('img');
  private readonly label = document.createElement('span');
  private readonly message = document.createElement('p');
  /** `fit` acompanha o tamanho da aba; número é escala fixa. */
  private zoom: 'fit' | number = 'fit';
  private objectUrl: string | undefined;
  private loadToken = 0;

  public constructor(
    uri: URI,
    private readonly deps: ImageViewerDeps
  ) {
    super(uri, BENTO_IMAGE_VIEWER_ID, deps);
    this.addClass('bento-image');
    this.buildDom();
    this.toDispose.push({ dispose: () => this.release() });
    void this.reload();
  }

  protected override onResize(msg: Parameters<BaseWidget['onResize']>[0]): void {
    super.onResize(msg);
    this.applyZoom();
  }

  private buildDom(): void {
    const bar = document.createElement('div');
    bar.className = 'bento-image-bar';
    this.label.className = 'bento-image-zoom';
    bar.append(
      this.button('codicon-screen-normal', 'Ajustar à tela', () => this.setZoom('fit')),
      this.button('codicon-zoom-out', 'Diminuir zoom', () => this.setZoom(stepZoom(this.currentScale(), -1))),
      this.button('codicon-zoom-in', 'Aumentar zoom', () => this.setZoom(stepZoom(this.currentScale(), 1))),
      this.button('codicon-screen-full', 'Tamanho real (100%)', () => this.setZoom(1)),
      this.label
    );
    if (isSvgPath(this.uri.path.ext)) {
      bar.append(this.button('codicon-code', 'Ver o código do SVG', () => this.deps.openAsText(this.uri)));
    }
    this.viewport.className = 'bento-image-viewport';
    this.image.className = 'bento-image-picture';
    this.image.alt = this.uri.path.base;
    this.image.draggable = false;
    this.image.addEventListener('load', () => this.applyZoom());
    this.image.addEventListener('error', () => this.showProblem('corrupt'));
    this.message.className = 'bento-image-error';
    this.message.setAttribute('role', 'alert');
    this.message.hidden = true;
    this.viewport.append(this.image, this.message);
    this.viewport.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    this.node.append(bar, this.viewport);
  }

  private button(icon: string, title: string, run: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bento-image-button codicon ${icon}`;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.addEventListener('click', run);
    return button;
  }

  private onWheel(event: WheelEvent): void {
    if (!event.ctrlKey) {
      return;
    }
    event.preventDefault();
    this.setZoom(stepZoom(this.currentScale(), event.deltaY < 0 ? 1 : -1));
  }

  private setZoom(zoom: 'fit' | number): void {
    this.zoom = zoom;
    this.applyZoom();
  }

  private currentScale(): number {
    if (this.zoom !== 'fit') {
      return this.zoom;
    }
    const image = { width: this.image.naturalWidth, height: this.image.naturalHeight };
    return fitScale(image, { width: this.viewport.clientWidth, height: this.viewport.clientHeight });
  }

  private applyZoom(): void {
    const scale = this.currentScale();
    this.image.style.width = `${Math.round(this.image.naturalWidth * scale)}px`;
    this.image.style.height = `${Math.round(this.image.naturalHeight * scale)}px`;
    this.label.textContent = this.image.naturalWidth > 0 ? zoomLabel(scale) : '';
  }

  /** Confere o arquivo e baixa de novo (sem cache) para um blob local da aba. */
  public async reload(): Promise<void> {
    const token = ++this.loadToken;
    const problem = await this.check();
    if (token !== this.loadToken || this.isDisposed) {
      return;
    }
    if (problem) {
      this.showProblem(problem);
      return;
    }
    const blob = await fetch(localFileUrl(this.uri.toString()), { cache: 'no-store' })
      .then((response) => (response.ok ? response.blob() : undefined))
      .catch(() => undefined);
    if (token !== this.loadToken || this.isDisposed) {
      return;
    }
    if (!blob) {
      this.showProblem('corrupt');
      return;
    }
    this.release();
    this.objectUrl = URL.createObjectURL(blob);
    this.message.hidden = true;
    this.image.hidden = false;
    this.image.src = this.objectUrl;
  }

  private async check(): Promise<ImageProblem | undefined> {
    const stat = await this.deps.files.resolve(this.uri, { resolveMetadata: true }).catch(() => undefined);
    if (!stat) {
      return 'missing';
    }
    if (stat.isDirectory) {
      return 'directory';
    }
    return (stat.size ?? 0) > IMAGE_MAX_BYTES ? 'too-big' : undefined;
  }

  private showProblem(problem: ImageProblem): void {
    this.image.hidden = true;
    this.image.removeAttribute('src');
    this.release();
    this.label.textContent = '';
    this.message.textContent = imageProblemMessage(problem, this.uri.path.base);
    this.message.hidden = false;
  }

  private release(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = undefined;
    }
  }
}
