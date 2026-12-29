import { type WebContentsView } from 'electron';
import { buildIdeCallScript, type IdeBridgeMethod } from '../../ide-mcp';
import { type ClaudeTerminalLaunch } from './ClaudeTerminalLauncher';
import { resolveFileReference } from './FileReferenceResolver';
import { claudeTerminalScript, openBrowserScript, openFileScript, runCommandScript } from './ideViewScripts';

/** O que o Bento manda para a view do Theia de uma aba; o pool cuida do ciclo de vida dela. */
export abstract class IdeViewActions {
  protected abstract readonly views: Map<string, WebContentsView>;
  protected abstract activeTabId: string | null;
  protected abstract covered: boolean;
  /** Pedido de foco que chegou com a view coberta: vale quando ela voltar. */
  protected focusWanted: WebContentsView | null = null;

  protected abstract activeView(): WebContentsView | null;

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
