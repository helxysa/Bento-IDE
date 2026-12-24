import { type BrowserWindow, type WebContentsView } from 'electron';
import { type LruTouchDecision } from '@bento/core-domain';
import { TASK_TAB_IPC_CHANNELS } from '../../../../shared/contracts/task-tabs-ipc';
import { buildIdeCallScript, type IdeBridgeMethod } from '../../ide-mcp';
import { type ClaudeTerminalLaunch } from './ClaudeTerminalLauncher';
import { resolveFileReference } from './FileReferenceResolver';
import { createIdeWebContentsView, ideViewBounds } from './ideWebContentsView';
import { claudeTerminalScript, openFileScript } from './ideViewScripts';
import { extractFileNameFromTheiaTitle } from './theiaTitle';
import { startTimer, type TimingSink } from '../../../shared/timing';

export class LruWebContentsViewPool {
  private readonly views = new Map<string, WebContentsView>();
  private activeTabId: string | null = null;
  private preloadedTabId: string | null = null;
  private hostWindow: BrowserWindow | null = null;
  private rightInsetPx = 0;

  /** `ideViewPreload`: ponte do navegador da aba exposta ao Theia (aba "Navegador"). */
  public constructor(private readonly ideViewPreload?: string, private readonly timing?: TimingSink) {}

  public attachToWindow(window: BrowserWindow): void {
    this.hostWindow = window;
    const sync = () => this.scheduleBoundsSync();
    window.on('resize', sync);
    window.on('maximize', sync);
    window.on('unmaximize', sync);
    window.on('enter-full-screen', sync);
    window.on('leave-full-screen', sync);
    window.on('show', sync);
    // Se a UI do shell recarregar (HMR, reload, crash), o estado React volta para a Overview.
    // As views do Theia vivem no processo main e ficariam visíveis por cima dela.
    window.webContents.on('did-start-loading', () => {
      this.hideAll();
      this.rightInsetPx = 0;
    });
  }

  public activate(tabId: string, targetUrl: string, lru: LruTouchDecision): void {
    if (!this.hostWindow || this.hostWindow.isDestroyed()) {
      return;
    }

    if (lru.evictedTabId && lru.evictedTabId !== tabId) {
      this.destroyView(lru.evictedTabId);
    }
    // Pré-carga acertada passa a ser do LRU (o use case já tocou a aba); errada sai, para não sobrar view fora do teto.
    if (this.preloadedTabId && this.preloadedTabId !== tabId) {
      this.destroyView(this.preloadedTabId);
    }
    this.preloadedTabId = null;
    const view = this.views.get(tabId) ?? this.mountView(this.hostWindow, tabId, targetUrl);

    this.activeTabId = tabId;
    this.updateVisibility();
    this.syncActiveBounds();
    this.emitActiveFileName(extractFileNameFromTheiaTitle(view.webContents.getTitle()));
  }

  public get activeTab(): string | null { return this.activeTabId; }

  /**
   * Pré-carga escondida antes do clique: a view nasce invisível, fora do LRU, e entra nele quando a aba
   * for ativada. No máximo 1 por vez: com outra ainda carregando não faz nada; carregada, é trocada.
   */
  public preload(tabId: string, targetUrl: string): boolean {
    const pending = this.preloadedTabId ? this.views.get(this.preloadedTabId) : undefined;
    if (!this.hostWindow || this.hostWindow.isDestroyed() || this.views.has(tabId) || pending?.webContents.isLoading()) {
      return false;
    }
    if (this.preloadedTabId) {
      this.destroyView(this.preloadedTabId);
    }
    this.preloadedTabId = tabId;
    const view = this.mountView(this.hostWindow, tabId, targetUrl);
    view.setVisible(false);
    view.setBounds(ideViewBounds(this.hostWindow.getContentBounds(), this.rightInsetPx));
    return true;
  }

  public hasView(tabId: string): boolean {
    return this.views.has(tabId);
  }

  private mountView(host: BrowserWindow, tabId: string, targetUrl: string): WebContentsView {
    const view = createIdeWebContentsView(this.ideViewPreload, host.webContents);
    view.webContents.on('page-title-updated', (_event, title) => {
      if (this.activeTabId === tabId) {
        this.emitActiveFileName(extractFileNameFromTheiaTitle(title));
      }
    });
    this.views.set(tabId, view);
    host.contentView.addChildView(view);
    void view.webContents.loadURL(targetUrl).then(startTimer(this.timing, 'view.loaded'), () => undefined);
    return view;
  }

  public remove(tabId: string): void {
    this.destroyView(tabId);
    if (this.activeTabId === tabId) {
      this.activeTabId = null;
    }
  }

  public hideAll(): void {
    this.activeTabId = null;
    for (const view of this.views.values()) {
      view.setVisible(false);
    }
  }

  /** Foto da view ativa (data URL), ou `null` se não há view visível. */
  public async captureActive(): Promise<string | null> {
    const image = await this.activeView()?.webContents.capturePage().catch(() => null);
    return image ? image.toDataURL() : null;
  }

  public setRightInset(widthPx: number): void {
    const normalized = Math.max(0, Math.round(widthPx));
    if (this.rightInsetPx === normalized) {
      return;
    }
    this.rightInsetPx = normalized;
    this.syncActiveBounds();
  }

  public async toggleTerminal(): Promise<void> {
    await this.runInView(this.activeView(), "window.dispatchEvent(new CustomEvent('bento:toggle-terminal'))", true);
  }

  /**
   * Abre a aba "Navegador" no editor do Theia; se o Theia ainda carrega, fica pendente. Globo: na aba
   * ativa, com foco. `auto` (o Claude começou a usar o navegador): na aba dele, sem foco.
   */
  public async openBrowserTab(tabId: string | null = null, auto = false): Promise<void> {
    const pending = auto ? "window.__bentoPendingBrowser ||= 'auto'" : "window.__bentoPendingBrowser = 'manual'";
    const event = `window.dispatchEvent(new CustomEvent('bento:open-browser', { detail: { auto: ${auto} } }))`;
    await this.runInView(tabId ? this.views.get(tabId) : this.activeView(), `${pending}; ${event}`, !auto);
  }

  /** Aba dona da view que mandou o IPC (a view do Theia só controla o próprio navegador). */
  public tabIdForWebContents(webContentsId: number): string | null {
    for (const [tabId, view] of this.views.entries()) {
      if (!view.webContents.isDestroyed() && view.webContents.id === webContentsId) {
        return tabId;
      }
    }
    return null;
  }

  /** Envia um evento para a janela principal (barra do Bento), se ela existir. */
  public sendToHost(channel: string, payload: unknown): void {
    if (this.hostWindow && !this.hostWindow.isDestroyed()) {
      this.hostWindow.webContents.send(channel, payload);
    }
  }

  /** Envia um evento para a view do Theia da aba, se ela estiver carregada (não hibernada). */
  public sendToTab(tabId: string, channel: string, payload: unknown): void {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(channel, payload);
    }
  }

  public async openFileInEditor(workspaceDirectory: string, rawReference: string): Promise<void> {
    if (!this.activeView()) {
      return;
    }
    const detail = await resolveFileReference(workspaceDirectory, rawReference);
    await this.runInView(this.activeView(), openFileScript(detail), true);
  }

  /**
   * Mostra ou esconde o terminal do Claude Code na aba ativa. O Theia anexa o terminal à sessão
   * tmux preparada pelo main; se o frontend ainda não carregou, o estado fica pendente.
   */
  public async setClaudeTerminal(request: {
    /** Aba que pediu: o CLI nunca vai para a aba que estiver à vista (troca no meio prendia o Claude de uma aba no Theia de outra). */
    readonly tabId?: string;
    readonly visible: boolean;
    readonly widthPx: number;
    readonly launch?: ClaudeTerminalLaunch;
    readonly restart?: boolean;
  }): Promise<void> {
    await this.runInView(request.tabId ? this.views.get(request.tabId) : this.activeView(), claudeTerminalScript(request), false);
  }

  /** Chama a ponte `window.__bentoIde` da view da aba (usada pelo servidor MCP). */
  public async callIde(tabId: string, method: IdeBridgeMethod, params: unknown): Promise<unknown> {
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed()) {
      throw new Error('A aba não está carregada no momento (hibernada).');
    }
    if (method === 'startEdit') {
      // A aprovação aparece como diálogo no Theia: só faz sentido com a aba à vista da pessoa.
      if (tabId !== this.activeTabId) {
        throw new Error('A aba não está ativa; peça para a pessoa abrir esta aba e tente de novo.');
      }
      view.webContents.focus();
    }
    return view.webContents.executeJavaScript(buildIdeCallScript(method, params));
  }

  public async typeCommandInTerminal(command: string, execute: boolean): Promise<void> {
    const script = `window.dispatchEvent(new CustomEvent('bento:run-command', { detail: ${JSON.stringify({ command, execute })} }))`;
    await this.runInView(this.activeView(), script, true);
  }

  private activeView(): WebContentsView | null {
    const view = this.activeTabId ? this.views.get(this.activeTabId) : undefined;
    return view && !view.webContents.isDestroyed() ? view : null;
  }

  /** Roda um script na view do Theia (sem view carregada, não faz nada). */
  private async runInView(view: WebContentsView | null | undefined, script: string, focus: boolean): Promise<void> {
    if (!view || view.webContents.isDestroyed()) {
      return;
    }
    if (focus) {
      view.webContents.focus();
    }
    await view.webContents.executeJavaScript(script).catch(() => undefined);
  }

  public disposeAll(): void {
    for (const tabId of Array.from(this.views.keys())) {
      this.destroyView(tabId);
    }
    this.activeTabId = null;
  }

  private updateVisibility(): void {
    for (const [id, view] of this.views.entries()) {
      view.setVisible(id === this.activeTabId);
    }
  }

  private scheduleBoundsSync(): void {
    this.syncActiveBounds();
    setTimeout(() => this.syncActiveBounds(), 60);
  }

  private syncActiveBounds(): void {
    const view = this.activeTabId ? this.views.get(this.activeTabId) : undefined;
    if (view && this.hostWindow && !this.hostWindow.isDestroyed()) {
      view.setBounds(ideViewBounds(this.hostWindow.getContentBounds(), this.rightInsetPx));
    }
  }

  private emitActiveFileName(fileName: string | null): void {
    if (!this.hostWindow || this.hostWindow.isDestroyed()) {
      return;
    }
    this.hostWindow.webContents.send(TASK_TAB_IPC_CHANNELS.ACTIVE_FILE_CHANGED, fileName);
  }

  private destroyView(tabId: string): void {
    const view = this.views.get(tabId);
    if (!view) {
      return;
    }
    if (this.hostWindow && !this.hostWindow.isDestroyed()) {
      this.hostWindow.contentView.removeChildView(view);
    }
    if (!view.webContents.isDestroyed()) {
      view.webContents.close({ waitForBeforeUnload: false });
    }
    this.views.delete(tabId);
    if (this.preloadedTabId === tabId) {
      this.preloadedTabId = null;
    }
  }
}
