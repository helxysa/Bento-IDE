import { type BrowserWindow, type WebContentsView } from 'electron';
import { type LruTouchDecision } from '@bento/core-domain';
import { TASK_TAB_IPC_CHANNELS } from '../../../../shared/contracts/task-tabs-ipc';
import { createIdeWebContentsView, ideViewBounds } from './ideWebContentsView';
import { IdeViewActions } from './IdeViewActions';
import { extractFileNameFromTheiaTitle } from './theiaTitle';
import { startTimer, type TimingSink } from '../../../shared/timing';
import { BackgroundRelax } from './BackgroundRelax';
import { FocusGuard } from './FocusGuard';
import { type ReadyStage } from '../../../../shared/contracts/claude-panel-ipc';
import { type ActivationKind, ViewReadiness } from './ViewReadiness';

export { PRELOAD_DEADLINE_MS } from './BackgroundRelax';

export class LruWebContentsViewPool extends IdeViewActions {
  protected readonly views = new Map<string, WebContentsView>();
  protected activeTabId: string | null = null;
  private preloadedTabId: string | null = null;
  private hostWindow: BrowserWindow | null = null;
  private rightInsetPx = 0;
  private leftInsetPx = 0;
  /** Muda a cada troca, fechamento ou saída: uma pré-carga pedida antes disso não vale mais. */
  private changes = 0;
  private readonly relax = new BackgroundRelax();
  private readonly focusGuard = new FocusGuard(() => !!this.hostWindow && !this.hostWindow.isDestroyed() && this.hostWindow.isFocused());
  private readonly readiness: ViewReadiness;
  /** Menu, modal ou Quadro por cima: nenhuma view aparece nem toma o foco (R82). */
  protected covered = false;

  /** `ideViewPreload`: ponte do navegador da aba exposta ao Theia (aba "Navegador"). */
  public constructor(private readonly ideViewPreload?: string, private readonly timing?: TimingSink) {
    super();
    this.readiness = new ViewReadiness(timing);
  }

  public get generation(): number { return this.changes; }

  public attachToWindow(window: BrowserWindow): void {
    this.hostWindow = window;
    const sync = () => this.scheduleBoundsSync();
    for (const event of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'show']) {
      window.on(event as 'resize', sync);
    }
    // Se a UI do shell recarregar (HMR, reload, crash), o estado React volta para a Overview.
    // As views do Theia vivem no processo main e ficariam visíveis por cima dela.
    this.focusGuard.watch(window.webContents, () => false);
    window.webContents.on('did-start-loading', () => {
      this.hideAll();
      this.covered = false;
      this.rightInsetPx = 0;
      this.leftInsetPx = 0;
    });
  }

  public activate(tabId: string, targetUrl: string, lru: LruTouchDecision, clickedAt: number = Date.now()): void {
    this.changes++;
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
    const kind = this.kindOf(tabId);
    this.preloadedTabId = null;
    const view = this.views.get(tabId) ?? this.mountView(this.hostWindow, tabId, targetUrl);
    if (kind === 'preloaded') {
      // Nasceu por baixo: volta para o topo.
      this.hostWindow.contentView.addChildView(view);
    }
    this.readiness.activated(tabId, kind, clickedAt);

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

  private kindOf(tabId: string): ActivationKind {
    if (this.preloadedTabId === tabId) {
      return 'preloaded';
    }
    return this.views.has(tabId) ? 'warm' : 'cold';
  }

  /** No máximo 1 pré-carga carregando por vez. */
  public canPreload(): boolean {
    const pending = this.preloadedTabId ? this.views.get(this.preloadedTabId) : undefined;
    return !!this.hostWindow && !this.hostWindow.isDestroyed() && !pending?.webContents.isLoading();
  }

  /**
   * Pré-carga antes do clique: a view fica fora do LRU até a aba ser ativada. Com uma aba à vista ela
   * monta por baixo, desenhando; sem, fica escondida. Carregada a anterior, ela é trocada.
   */
  public preload(tabId: string, targetUrl: string): boolean {
    if (!this.canPreload() || this.views.has(tabId) || !this.hostWindow) {
      return false;
    }
    if (this.preloadedTabId) {
      this.destroyView(this.preloadedTabId);
    }
    this.preloadedTabId = tabId;
    const view = this.mountView(this.hostWindow, tabId, targetUrl);
    this.hostWindow.contentView.addChildView(view, 0);
    view.setBounds(ideViewBounds(this.hostWindow.getContentBounds(), this.rightInsetPx, this.leftInsetPx));
    if (this.activeTabId) {
      this.relax.start(tabId, view.webContents);
    }
    this.updateVisibility();
    return true;
  }

  /** A view avisou que a IDE (ou o CLI) está pronta. */
  public markReady(tabId: string, stage: ReadyStage = 'ide'): void {
    if (stage === 'ide') {
      this.relax.end(tabId);
    }
    this.readiness.report(tabId, stage);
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
    this.focusGuard.watch(view.webContents, () => this.preloadedTabId === tabId);
    this.views.set(tabId, view);
    this.readiness.mounted(tabId);
    host.contentView.addChildView(view);
    void view.webContents.loadURL(targetUrl).then(startTimer(this.timing, 'view.loaded'), () => undefined);
    return view;
  }

  public remove(tabId: string): void {
    this.changes++;
    this.destroyView(tabId);
    if (this.activeTabId === tabId) {
      this.activeTabId = null;
      this.updateVisibility();
    }
  }

  public hideAll(): void {
    this.changes++;
    this.readiness.leave();
    this.activeTabId = null;
    for (const view of this.views.values()) {
      view.setVisible(false);
    }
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

  /** Envia um evento para a janela principal (barra do Bento), se ela existir. */
  public sendToHost(channel: string, payload: unknown): void {
    if (this.hostWindow && !this.hostWindow.isDestroyed()) {
      this.hostWindow.webContents.send(channel, payload);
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
      // A pré-carregada só aparece por baixo da ativa: sozinha cobriria a tela do Bento (R82).
      const behind = id === this.preloadedTabId && this.activeTabId !== null;
      view.setVisible(!this.covered && (id === this.activeTabId || behind));
    }
  }

  private scheduleBoundsSync(): void {
    this.syncActiveBounds();
    setTimeout(() => this.syncActiveBounds(), 60);
  }

  /** A pré-carregada vai junto com a ativa: maior que ela, apareceria pelas bordas (R89). */
  private syncActiveBounds(): void {
    if (!this.activeTabId || !this.hostWindow || this.hostWindow.isDestroyed()) {
      return;
    }
    const bounds = ideViewBounds(this.hostWindow.getContentBounds(), this.rightInsetPx, this.leftInsetPx);
    [this.activeTabId, this.preloadedTabId].forEach((id) => (id ? this.views.get(id)?.setBounds(bounds) : undefined));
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
    this.relax.end(tabId);
    this.readiness.forget(tabId);
    this.claudeStates.delete(tabId);
    if (this.preloadedTabId === tabId) {
      this.preloadedTabId = null;
    }
  }
}
