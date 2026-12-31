import { type WebContentsView } from 'electron';
import { buildIdeCallScript, type IdeBridgeMethod } from '../../ide-mcp';
import { type ClaudeTerminalLaunch } from './ClaudeTerminalLauncher';
import { resolveFileReference } from './FileReferenceResolver';
import { accentScript, claudeTerminalScript, openBrowserScript, openFileScript, runCommandScript } from './ideViewScripts';

type ClaudeState = Parameters<typeof claudeTerminalScript>[0] & { readonly restart?: boolean };

/** Guardado sem `restart`: recarregar a página não pode reiniciar a conversa. */
function withoutRestart({ restart: _once, ...lasting }: ClaudeState): ClaudeState {
  return lasting;
}

/** O que o Bento manda para a view do Theia de uma aba; o pool cuida do ciclo de vida dela. */
export abstract class IdeViewActions {
  protected abstract readonly views: Map<string, WebContentsView>;
  protected abstract activeTabId: string | null;
  protected abstract covered: boolean;
  /** Pedido de foco que chegou com a view coberta: vale quando ela voltar. */
  protected focusWanted: WebContentsView | null = null;
  /** Último pedido do painel do CLI de cada view viva. */
  protected readonly claudeStates = new Map<string, ClaudeState>();

  /** Cor de cada aba: a view que (re)carrega a recebe de novo. */
  private readonly accents = new Map<string, string>();

  protected abstract activeView(): WebContentsView | null;

  public async setAccent(tabId: string, css: string): Promise<void> {
    this.accents.set(tabId, css);
    await this.runInView(this.views.get(tabId), accentScript(css), false);
  }

  public async toggleTerminal(): Promise<void> {
    await this.runInView(this.activeView(), "window.dispatchEvent(new CustomEvent('bento:toggle-terminal'))", true);
  }

  /**
   * Abre a aba "Navegador" no editor do Theia; se o Theia ainda carrega, fica pendente. Globo: na aba
   * ativa, com foco. `auto` (o Claude começou a usar o navegador): na aba dele, sem foco.
   */
  public async openBrowserTab(tabId: string | null = null, auto = false): Promise<void> {
    await this.runInView(tabId ? this.views.get(tabId) : this.activeView(), openBrowserScript(auto), !auto);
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
    readonly widthPx: number | null;
    readonly launch?: ClaudeTerminalLaunch;
    readonly restart?: boolean;
  }): Promise<boolean> {
    const tabId = request.tabId ?? this.activeTabId;
    if (!tabId) {
      return false;
    }
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed()) {
      // View ainda não criada (aba hibernada voltando): vai no `did-finish-load` dela.
      this.claudeStates.set(tabId, request);
      return true;
    }
    this.claudeStates.set(tabId, withoutRestart(request));
    return view.webContents.executeJavaScript(claudeTerminalScript(request)).then(() => true, () => false);
  }

  /** A sessão tmux vai ser recriada: o Theia descarta o terminal antigo, sem avisar que fechou. */
  public async detachClaude(tabId: string): Promise<void> {
    await this.runInView(this.views.get(tabId), claudeTerminalScript({ visible: false, widthPx: null, restart: true }), false);
  }

  /** O CLI fechou na tela: a view que recarregar não o reabre sozinha. */
  public forgetClaude(tabId: string): void {
    this.claudeStates.delete(tabId);
  }

  /** A view (re)carregou: o Theia novo não sabe se o CLI estava aberto. */
  protected replayClaude(tabId: string): void {
    const accent = this.accents.get(tabId);
    if (accent) {
      void this.runInView(this.views.get(tabId), accentScript(accent), false);
    }
    const state = this.claudeStates.get(tabId);
    if (state) {
      this.claudeStates.set(tabId, withoutRestart(state));
      void this.runInView(this.views.get(tabId), claudeTerminalScript(state), false);
    }
  }

  /** Chama a ponte `window.__bentoIde` da view da aba (usada pelo servidor MCP). */
  public async callIde(tabId: string, method: IdeBridgeMethod, params: unknown): Promise<unknown> {
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed()) {
      throw new Error('A aba não está carregada no momento (hibernada).');
    }
    if (method === 'startEdit') {
      // A aprovação aparece como diálogo no Theia: só faz sentido com a aba à vista da pessoa.
      if (this.covered) {
        throw new Error('Há um menu ou modal do Bento por cima do IDE; peça para a pessoa fechar e tente de novo.');
      }
      if (tabId !== this.activeTabId) {
        throw new Error('A aba não está ativa; peça para a pessoa abrir esta aba e tente de novo.');
      }
      view.webContents.focus();
    }
    return view.webContents.executeJavaScript(buildIdeCallScript(method, params));
  }

  public async typeCommandInTerminal(command: string, execute: boolean): Promise<void> {
    await this.runInView(this.activeView(), runCommandScript(command, execute), true);
  }

  /** Foto da view ativa (data URL), ou `null` se não há view visível. */
  public async captureActive(): Promise<string | null> {
    const image = await this.activeView()?.webContents.capturePage().catch(() => null);
    return image ? image.toDataURL() : null;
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

  /** Envia um evento para a view do Theia da aba, se ela estiver carregada (não hibernada). */
  public sendToTab(tabId: string, channel: string, payload: unknown): void {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(channel, payload);
    }
  }

  /** Roda um script na view do Theia (sem view carregada, não faz nada). */
  protected async runInView(view: WebContentsView | null | undefined, script: string, focus: boolean): Promise<void> {
    if (!view || view.webContents.isDestroyed()) {
      return;
    }
    if (focus && this.covered) {
      this.focusWanted = view;
    } else if (focus) {
      view.webContents.focus();
    }
    await view.webContents.executeJavaScript(script).catch(() => undefined);
  }
}
