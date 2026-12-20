import { BaseWidget } from '@theia/core/lib/browser/widgets/widget';
import { type Message } from '@theia/core/shared/@lumino/messaging';

export const BENTO_BROWSER_WIDGET_ID = 'bento-browser';

interface BrowserState {
  readonly status: 'stopped' | 'starting' | 'running' | 'error';
  readonly url: string | null;
  readonly error: string | null;
}

type Response<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: { readonly message: string } };

/** `window.bentoBrowser`, exposto pelo preload da view do Bento (só existe dentro do app). */
interface BentoBrowserApi {
  start(): Promise<Response<BrowserState>>;
  stop(): Promise<Response<BrowserState>>;
  state(): Promise<Response<BrowserState>>;
  watch(size: { width: number; height: number }): Promise<Response<null>>;
  unwatch(): Promise<Response<null>>;
  navigate(url: string): Promise<Response<BrowserState>>;
  onFrame(listener: (frame: { data: string }) => void): () => void;
  onState(listener: (state: BrowserState) => void): () => void;
}

const STOPPED: BrowserState = { status: 'stopped', url: null, error: null };
const MIN_SIZE = 100;
const RESIZE_DEBOUNCE_MS = 120;
/** Rodando, à vista e sem nenhuma imagem depois disto: pede a transmissão de novo. */
const NO_FRAME_RETRY_MS = 4000;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent?.appendChild(node);
  return node;
}

/**
 * Navegador headless da aba, ao vivo, como uma aba do editor (fecha no X, como um arquivo).
 * Quem age na página é o Playwright do Claude; aqui se assiste e se digita o endereço.
 * O navegador headless acompanha o tamanho da aba, então a página fica responsiva.
 */
export class BentoBrowserWidget extends BaseWidget {
  private readonly api = (window as Window & { bentoBrowser?: BentoBrowserApi }).bentoBrowser;
  private state: BrowserState = STOPPED;
  private readonly dot: HTMLSpanElement;
  private readonly input: HTMLInputElement;
  private readonly runButton: HTMLButtonElement;
  private readonly viewport: HTMLDivElement;
  private readonly image: HTMLImageElement;
  private readonly message: HTMLParagraphElement;
  private watchedSize: string | null = null;
  private resizeTimer: number | undefined;
  private healTimer: number | undefined;

  public constructor() {
    super();
    this.id = BENTO_BROWSER_WIDGET_ID;
    this.title.label = 'Navegador';
    this.title.caption = 'Navegador da aba (ao vivo)';
    this.title.iconClass = 'codicon codicon-globe';
    this.title.closable = true;
    this.addClass('bento-browser');
    this.node.tabIndex = -1;

    const header = element('form', 'bento-browser-header', this.node);
    this.dot = element('span', 'bento-browser-dot', header);
    this.input = element('input', 'bento-browser-address theia-input', header);
    this.input.placeholder = 'Digite um endereço';
    this.input.spellcheck = false;
    this.input.setAttribute('aria-label', 'Endereço');
    this.runButton = element('button', 'bento-browser-run', header);
    this.runButton.type = 'button';
    this.viewport = element('div', 'bento-browser-viewport', this.node);
    this.image = element('img', 'bento-browser-frame', this.viewport);
    this.image.alt = 'Página do navegador da aba';
    this.image.draggable = false;
    this.message = element('p', 'bento-browser-message', this.viewport);

    header.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.navigate(this.input.value);
    });
    this.input.addEventListener('focus', () => this.input.select());
    this.input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.input.value = this.state.url ?? '';
        this.input.blur();
      }
    });
    this.runButton.addEventListener('click', () => void this.toggleRun());
    this.connect();
    this.render();
  }

  protected override onActivateRequest(msg: Message): void {
    super.onActivateRequest(msg);
    this.input.focus();
  }

  protected override onAfterShow(msg: Message): void {
    super.onAfterShow(msg);
    this.syncWatch();
  }

  protected override onAfterHide(msg: Message): void {
    super.onAfterHide(msg);
    this.stopWatching();
  }

  public override dispose(): void {
    if (!this.isDisposed) {
      window.clearTimeout(this.resizeTimer);
      window.clearTimeout(this.healTimer);
      this.stopWatching();
    }
    super.dispose();
  }

  private connect(): void {
    const { api } = this;
    if (!api) {
      return;
    }
    void api.state().then((response) => response.ok && this.setState(response.data));
    const offState = api.onState((next) => this.setState(next));
    const offFrame = api.onFrame((frame) => {
      this.image.src = `data:image/jpeg;base64,${frame.data}`;
      this.image.classList.add('bento-browser-frame-visible');
      this.message.hidden = true;
    });
    const observer = new ResizeObserver(() => {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.syncWatch(), RESIZE_DEBOUNCE_MS);
    });
    observer.observe(this.viewport);
    this.toDispose.push({ dispose: () => (offState(), offFrame(), observer.disconnect()) });
  }

  private setState(next: BrowserState): void {
    const wasRunning = this.state.status === 'running';
    this.state = next;
    if (wasRunning && next.status !== 'running') {
      this.watchedSize = null;
      this.clearFrame();
    }
    this.render();
    this.syncWatch();
  }

  /** Transmite só com a aba à vista e o navegador rodando, no tamanho atual da área. */
  private syncWatch(): void {
    if (!this.api || !this.isVisible || this.state.status !== 'running') {
      return;
    }
    const width = Math.max(MIN_SIZE, Math.floor(this.viewport.clientWidth));
    const height = Math.max(MIN_SIZE, Math.floor(this.viewport.clientHeight));
    const size = `${width}x${height}`;
    if (size === this.watchedSize || this.viewport.clientWidth === 0) {
      return;
    }
    this.watchedSize = size;
    void this.api.watch({ width: Math.min(width, 4000), height: Math.min(height, 4000) });
    this.scheduleHeal();
  }

  /**
   * Navegador rodando e nenhuma imagem: o pedido de transmissão pode ter se perdido (navegador
   * reiniciando). Pede de novo até chegar a primeira imagem, enquanto a aba estiver à vista.
   */
  private scheduleHeal(): void {
    window.clearTimeout(this.healTimer);
    this.healTimer = window.setTimeout(() => {
      const hasFrame = this.image.classList.contains('bento-browser-frame-visible');
      if (!hasFrame && this.isVisible && this.state.status === 'running') {
        this.watchedSize = null;
        this.syncWatch();
      }
    }, NO_FRAME_RETRY_MS);
  }

  private stopWatching(): void {
    if (this.api && this.watchedSize) {
      this.watchedSize = null;
      void this.api.unwatch();
    }
  }

  private async toggleRun(): Promise<void> {
    if (!this.api) {
      return;
    }
    const response = await (this.state.status === 'running' ? this.api.stop() : this.api.start());
    this.setState(response.ok ? response.data : { ...STOPPED, status: 'error', error: response.error.message });
  }

  private async navigate(raw: string): Promise<void> {
    if (!this.api || !raw.trim()) {
      return;
    }
    this.input.blur();
    const response = await this.api.navigate(raw);
    this.setState(response.ok ? response.data : { ...STOPPED, status: 'error', error: response.error.message });
  }

  private clearFrame(): void {
    this.image.removeAttribute('src');
    this.image.classList.remove('bento-browser-frame-visible');
  }

  private render(): void {
    const running = this.state.status === 'running';
    this.dot.classList.toggle('bento-browser-dot-on', running);
    if (document.activeElement !== this.input) {
      this.input.value = this.state.url ?? '';
    }
    this.runButton.className = `bento-browser-run codicon ${running ? 'codicon-debug-stop' : 'codicon-play'}`;
    this.runButton.title = running ? 'Parar o navegador da aba' : 'Iniciar o navegador da aba';
    this.runButton.setAttribute('aria-label', running ? 'Parar navegador' : 'Iniciar navegador');
    this.title.caption = this.state.url ? `Navegador: ${this.state.url}` : 'Navegador da aba (ao vivo)';
    const hasFrame = this.image.classList.contains('bento-browser-frame-visible');
    this.message.hidden = hasFrame && running;
    this.message.textContent = this.messageText(running);
  }

  private messageText(running: boolean): string {
    if (!this.api) {
      return 'O navegador da aba só funciona dentro do Bento.';
    }
    if (this.state.error) {
      return this.state.error;
    }
    if (this.state.status === 'starting') {
      return 'Iniciando o navegador...';
    }
    return running
      ? 'Digite um endereço acima ou peça ao Claude para abrir uma página.'
      : 'Navegador parado. Ele inicia junto com o Claude CLI da aba, ou clique em ▶.';
  }
}
