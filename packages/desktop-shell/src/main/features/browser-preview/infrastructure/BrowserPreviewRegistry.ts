import path from 'node:path';
import { type BrowserPreviewStateDto, debugPortForTab, nextFreeDebugPort, normalizeBrowserUrl, stoppedState } from '@bento/core-domain';
import { BrowserActivityObserver } from './BrowserActivityObserver';
import { CdpConnection } from './CdpConnection';
import { navigateNewestPage } from './navigateNewestPage';
import { type BrowserEndpoint, HeadlessBrowserProcess } from './HeadlessBrowserProcess';
import { LazyCdpProxy } from './LazyCdpProxy';
import { type ScreencastFrame, ScreencastSession, type ScreencastSize } from './ScreencastSession';

export interface BrowserPreviewRegistryDeps {
  readonly findBinary: () => Promise<string | null>;
  /** Pasta privada onde ficam os perfis temporários (um por aba). */
  readonly profileRoot: string;
  readonly resolvePortOffset: (tabId: string) => Promise<number | null>;
  readonly emitState: (state: BrowserPreviewStateDto) => void;
  readonly emitFrame: (tabId: string, frame: ScreencastFrame) => void;
  /** Bolinha do globo: `unseen` = o Claude abriu/navegou página sem a aba Navegador transmitindo. */
  readonly emitActivity?: (tabId: string, unseen: boolean) => void;
  /** Tela "Ferramentas": com o navegador desligado ele não sobe (nem pelo ▶ da aba Navegador). */
  readonly isEnabled?: () => Promise<boolean>;
  /** Ociosidade do navegador sob demanda (padrão: 15 min sem tráfego, checado a cada 1 min). */
  readonly idle?: { readonly idleMs: number; readonly checkEveryMs: number };
}

interface Entry {
  readonly process: HeadlessBrowserProcess;
  /** Porta fixa da aba; o Chromium escuta numa porta interna e o proxy liga as duas. */
  readonly port: number;
  proxy: LazyCdpProxy | null;
  /** Subida em andamento: chamadas simultâneas (proxy, ▶) esperam a mesma, sem 2º Chromium. */
  starting: Promise<string> | null;
  endpoint: BrowserEndpoint | null;
  state: BrowserPreviewStateDto;
  watch: { readonly cdp: CdpConnection; readonly session: ScreencastSession } | null;
  observer: BrowserActivityObserver | null;
}

/** Um Chromium headless por aba: sobe, para, e transmite a página só enquanto o painel estiver aberto. */
export class BrowserPreviewRegistry {
  private readonly entries = new Map<string, Entry>();

  public constructor(private readonly deps: BrowserPreviewRegistryDeps) {}

  public state(tabId: string): BrowserPreviewStateDto {
    return this.entries.get(tabId)?.state ?? stoppedState(tabId);
  }

  /**
   * Endpoint fixo da aba para o `--cdp-endpoint` do MCP, sem subir o Chromium: ele sobe na primeira
   * conexão e para depois de um tempo sem tráfego e sem a aba Navegador assistindo.
   */
  public async reserve(tabId: string): Promise<string> {
    await this.assertEnabled();
    const entry = await this.entryFor(tabId);
    if (!entry.proxy) {
      const proxy = new LazyCdpProxy({
        port: entry.port,
        ensureTarget: async () => Number(new URL(await this.ensure(tabId)).port),
        onIdle: () => void this.stopIfIdle(tabId),
        ...this.deps.idle
      });
      entry.proxy = proxy;
      await proxy.listen().catch((error: unknown) => {
        entry.proxy = null;
        this.update(tabId, { status: 'error', error: error instanceof Error ? error.message : 'Porta indisponível.' });
        throw error;
      });
    }
    return `http://127.0.0.1:${entry.port}`;
  }

  /** Garante o navegador da aba e devolve o endpoint HTTP interno dele. */
  public async ensure(tabId: string): Promise<string> {
    await this.assertEnabled();
    const entry = await this.entryFor(tabId);
    if (entry.endpoint && entry.process.isRunning()) {
      return entry.endpoint.httpUrl;
    }
    entry.starting ??= this.start(tabId, entry).finally(() => {
      entry.starting = null;
    });
    return entry.starting;
  }

  private async start(tabId: string, entry: Entry): Promise<string> {
    this.update(tabId, { status: 'starting', error: null });
    try {
      entry.endpoint = await entry.process.start(() => this.handleExit(tabId));
      this.update(tabId, { status: 'running' });
      await this.observe(tabId, entry, entry.endpoint.wsUrl);
      return entry.endpoint.httpUrl;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Falha ao iniciar o navegador.';
      this.update(tabId, { status: 'error', error: message });
      throw error;
    }
  }

  public async stop(tabId: string): Promise<void> {
    const entry = this.entries.get(tabId);
    if (!entry) {
      return;
    }
    await this.unwatch(tabId);
    this.closeObserver(entry);
    await entry.process.stop();
    entry.endpoint = null;
    this.update(tabId, { status: 'stopped', url: null, error: null });
  }

  /** Barra de endereço do painel: abre a URL na página mais nova (a mesma que o painel mostra). */
  public async navigate(tabId: string, input: string): Promise<void> {
    const url = normalizeBrowserUrl(input);
    if (!url) {
      throw new Error('Endereço inválido.');
    }
    await this.ensure(tabId);
    const wsUrl = this.entries.get(tabId)?.endpoint?.wsUrl;
    if (!wsUrl) {
      throw new Error('Navegador da aba não está rodando.');
    }
    await navigateNewestPage(wsUrl, url);
  }

  /** Transmite a página no tamanho pedido; se já transmite, só acompanha o novo tamanho. */
  public async watch(tabId: string, size: ScreencastSize): Promise<void> {
    const entry = this.entries.get(tabId);
    if (!entry?.endpoint) {
      return;
    }
    if (entry.watch) {
      await entry.watch.session.resize(size);
      return;
    }
    const cdp = await CdpConnection.open(entry.endpoint.wsUrl);
    const raced = this.entries.get(tabId)?.watch;
    if (raced) {
      // Outra chamada abriu a transmissão enquanto esta conectava.
      cdp.close();
      await raced.session.resize(size);
      return;
    }
    const session = new ScreencastSession(cdp, size, (frame) => this.forward(tabId, frame));
    entry.watch = { cdp, session };
    this.deps.emitActivity?.(tabId, false);
    await session.start();
  }

  public async unwatch(tabId: string): Promise<void> {
    const entry = this.entries.get(tabId);
    const watch = entry?.watch;
    if (!entry || !watch) {
      return;
    }
    entry.watch = null;
    await watch.session.stop().catch(() => undefined);
    watch.cdp.close();
  }

  public async remove(tabId: string): Promise<void> {
    await this.stop(tabId);
    this.entries.get(tabId)?.proxy?.close();
    this.entries.delete(tabId);
  }

  public async stopAll(): Promise<void> {
    await Promise.all([...this.entries.keys()].map((tabId) => this.remove(tabId)));
  }

  /** Fechamento do app: mata todos os navegadores na hora, sem esperar. */
  public killAllNow(): void {
    this.entries.forEach((entry) => {
      entry.watch?.cdp.close();
      entry.observer?.close();
      entry.proxy?.close();
      entry.process.killNow();
    });
    this.entries.clear();
  }

  private async entryFor(tabId: string): Promise<Entry> {
    const existing = this.entries.get(tabId);
    if (existing) {
      return existing;
    }
    const [binary, portOffset] = await Promise.all([this.deps.findBinary(), this.deps.resolvePortOffset(tabId)]);
    if (!binary) {
      throw new Error('Chromium não encontrado. Rode `npx playwright install chromium` ou defina BENTO_BROWSER_PATH.');
    }
    if (portOffset === null) {
      throw new Error('Aba não encontrada.');
    }
    const profileDir = path.join(this.deps.profileRoot, tabId.replace(/[^A-Za-z0-9_-]/g, '_'));
    const browser = new HeadlessBrowserProcess({ binary, port: 0, profileDir });
    const port = nextFreeDebugPort(debugPortForTab(portOffset), [...this.entries.values()].map((item) => item.port));
    const entry: Entry = { process: browser, port, proxy: null, starting: null, endpoint: null, state: stoppedState(tabId), watch: null, observer: null };
    this.entries.set(tabId, entry);
    return entry;
  }

  private async assertEnabled(): Promise<void> {
    if (this.deps.isEnabled && !(await this.deps.isEnabled())) {
      throw new Error('Navegador da aba desligado em Configurações > Ferramentas.');
    }
  }

  /** Ninguém assistindo: para; o MCP reconecta pelo proxy (e o Chromium sobe de novo) na próxima chamada. */
  private async stopIfIdle(tabId: string): Promise<void> {
    const entry = this.entries.get(tabId);
    if (entry && !entry.watch && entry.process.isRunning()) {
      await this.stop(tabId);
    }
  }

  /** Sem o observador o navegador funciona igual, só sem a bolinha. */
  private async observe(tabId: string, entry: Entry, wsUrl: string): Promise<void> {
    this.closeObserver(entry);
    entry.observer = await BrowserActivityObserver.open(wsUrl, () => {
      if (!this.entries.get(tabId)?.watch) {
        this.deps.emitActivity?.(tabId, true);
      }
    }).catch(() => null);
  }

  private closeObserver(entry: Entry): void {
    entry.observer?.close();
    entry.observer = null;
  }

  private forward(tabId: string, frame: ScreencastFrame): void {
    if (frame.url !== this.state(tabId).url) {
      this.update(tabId, { url: frame.url });
    }
    this.deps.emitFrame(tabId, frame);
  }

  private handleExit(tabId: string): void {
    const entry = this.entries.get(tabId);
    if (entry) {
      entry.endpoint = null;
      this.closeObserver(entry);
      void this.unwatch(tabId);
    }
    this.update(tabId, { status: 'stopped', url: null });
  }

  private update(tabId: string, patch: Partial<Omit<BrowserPreviewStateDto, 'tabId'>>): void {
    const entry = this.entries.get(tabId);
    const next = { ...this.state(tabId), ...patch };
    if (entry) {
      entry.state = next;
    }
    this.deps.emitState(next);
  }
}
