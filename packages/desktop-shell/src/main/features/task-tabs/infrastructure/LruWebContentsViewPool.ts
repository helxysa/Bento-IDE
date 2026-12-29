import { type BrowserWindow, type WebContentsView } from 'electron';
import { type LruTouchDecision } from '@bento/core-domain';
import { TASK_TAB_IPC_CHANNELS } from '../../../../shared/contracts/task-tabs-ipc';
import { createIdeWebContentsView, ideViewBounds } from './ideWebContentsView';
import { IdeViewActions } from './IdeViewActions';
import { extractFileNameFromTheiaTitle } from './theiaTitle';
import { startTimer, type TimingSink } from '../../../shared/timing';

export class LruWebContentsViewPool extends IdeViewActions {
  protected readonly views = new Map<string, WebContentsView>();
  protected activeTabId: string | null = null;
  private preloadedTabId: string | null = null;
  private hostWindow: BrowserWindow | null = null;
  private rightInsetPx = 0;
  private leftInsetPx = 0;
  /** Menu, modal ou Quadro por cima: nenhuma view aparece nem toma o foco (R82). */
  protected covered = false;

  /** `ideViewPreload`: ponte do navegador da aba exposta ao Theia (aba "Navegador"). */
  public constructor(private readonly ideViewPreload?: string, private readonly timing?: TimingSink) {
    super();
  }

  public attachToWindow(window: BrowserWindow): void {
    this.hostWindow = window;
    const sync = () => this.scheduleBoundsSync();
    for (const event of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'show']) {
      window.on(event as 'resize', sync);
    }
    // Se a UI do shell recarregar (HMR, reload, crash), o estado React volta para a Overview.
    // As views do Theia vivem no processo main e ficariam visíveis por cima dela.
    window.webContents.on('did-start-loading', () => {
      this.hideAll();
      this.covered = false;
      this.rightInsetPx = 0;
      this.leftInsetPx = 0;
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

  public setCovered(covered: boolean): void {
    this.covered = covered;
    this.updateVisibility();
    if (!covered && this.focusWanted && this.focusWanted === this.activeView()) {
      this.focusWanted.webContents.focus();
    }
    this.focusWanted = null;
  }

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
    view.setBounds(ideViewBounds(this.hostWindow.getContentBounds(), this.rightInsetPx, this.leftInsetPx));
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
    view.webContents.on('did-finish-load', () => this.replayClaude(tabId));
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

  /** Largura da lateral de Workspaces: a view é nativa e ficaria por cima dela (R89). */
  public setLeftInset(widthPx: number): void {
    this.leftInsetPx = Math.max(0, Math.round(widthPx));
    this.syncActiveBounds();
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

  protected activeView(): WebContentsView | null {
    const view = this.activeTabId ? this.views.get(this.activeTabId) : undefined;
    return view && !view.webContents.isDestroyed() ? view : null;
  }

  public disposeAll(): void {
    for (const tabId of Array.from(this.views.keys())) {
      this.destroyView(tabId);
    }
    this.activeTabId = null;
  }

  private updateVisibility(): void {
    for (const [id, view] of this.views.entries()) {
      view.setVisible(id === this.activeTabId && !this.covered);
    }
  }

  private scheduleBoundsSync(): void {
    this.syncActiveBounds();
    setTimeout(() => this.syncActiveBounds(), 60);
  }

  private syncActiveBounds(): void {
    const view = this.activeTabId ? this.views.get(this.activeTabId) : undefined;
    if (view && this.hostWindow && !this.hostWindow.isDestroyed()) {
      view.setBounds(ideViewBounds(this.hostWindow.getContentBounds(), this.rightInsetPx, this.leftInsetPx));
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
    this.claudeStates.delete(tabId);
    if (this.preloadedTabId === tabId) {
      this.preloadedTabId = null;
    }
  }
}
