import { BaseWidget } from '@theia/core/lib/browser/widgets/widget';
import { type Navigatable } from '@theia/core/lib/browser/navigatable-types';
import { type MarkdownRenderer } from '@theia/core/lib/browser/markdown-rendering/markdown-renderer';
import { type Message } from '@theia/core/shared/@lumino/messaging';
import URI from '@theia/core/lib/common/uri';
import { type FileService } from '@theia/filesystem/lib/browser/file-service';

export const BENTO_MARKDOWN_PREVIEW_ID = 'bento-markdown-preview';

export interface MarkdownPreviewDeps {
  readonly renderer: MarkdownRenderer;
  readonly files: FileService;
  readonly iconFor: (uri: URI) => string;
  /** Abre um link do documento (arquivo do projeto ou endereço externo). */
  readonly openLink: (uri: URI) => void;
}

const slug = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');

/**
 * Markdown renderizado, como aba do editor. É o jeito padrão de abrir `.md`; o lápis da barra
 * da aba troca para o editor de texto. Acompanha o arquivo quando ele muda no disco.
 */
export class BentoMarkdownPreviewWidget extends BaseWidget implements Navigatable {
  private readonly article: HTMLElement;
  private renderToken = 0;

  public constructor(
    public readonly uri: URI,
    private readonly deps: MarkdownPreviewDeps
  ) {
    super();
    this.id = `${BENTO_MARKDOWN_PREVIEW_ID}:${uri.toString()}`;
    this.title.label = uri.path.base;
    this.title.caption = uri.path.fsPath();
    this.title.iconClass = deps.iconFor(uri);
    this.title.closable = true;
    this.addClass('bento-markdown');
    this.node.tabIndex = -1;
    this.article = document.createElement('article');
    this.article.className = 'bento-markdown-body';
    this.node.appendChild(this.article);
    this.article.addEventListener('click', (event) => this.handleClick(event));
    this.toDispose.push(
      deps.files.onDidFilesChange((event) => {
        if (event.contains(this.uri)) {
          void this.refresh();
        }
      })
    );
    void this.refresh();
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

  public async refresh(): Promise<void> {
    const token = ++this.renderToken;
    let text: string;
    try {
      text = (await this.deps.files.read(this.uri)).value;
    } catch {
      text = '_Não foi possível ler o arquivo._';
    }
    if (token !== this.renderToken || this.isDisposed) {
      return;
    }
    const scrollTop = this.node.scrollTop;
    const { element } = this.deps.renderer.render({ value: text });
    element.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
      heading.id = slug(heading.textContent ?? '');
    });
    this.article.replaceChildren(...Array.from(element.childNodes));
    this.node.scrollTop = scrollTop;
  }

  private handleClick(event: MouseEvent): void {
    const anchor = (event.target as HTMLElement | null)?.closest('a');
    const href = anchor?.getAttribute('href');
    if (!href) {
      return;
    }
    event.preventDefault();
    if (href.startsWith('#')) {
      this.article.querySelector(`[id="${CSS.escape(decodeURIComponent(href.slice(1)))}"]`)?.scrollIntoView();
      return;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      this.deps.openLink(new URI(href));
      return;
    }
    const [target] = href.split('#');
    this.deps.openLink(this.uri.parent.resolve(decodeURIComponent(target ?? '')));
  }
}
