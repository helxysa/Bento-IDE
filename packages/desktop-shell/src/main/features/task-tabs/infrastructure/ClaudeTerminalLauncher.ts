import { cliCapabilities } from './claudeCliVersion';
import crypto from 'node:crypto';
import { claudeSessionName, DEFAULT_TOOLS_SETTINGS, type EnsureTerminalSessionRequest, type SessionCommand } from '@bento/core-domain';
import { buildClaudeCommand, type ClaudeCommandOptions, type ConversationFlags } from './claudeCommand';
import { trackClaudeLaunch } from './claudeLaunchStamp';
import { claudePrompt } from './claudePrompt';
import { claudeBinFor } from './claudeTabCheck';
import { type ClaudeTerminalLaunch, type ClaudeTerminalLauncherDeps, type ClaudeTerminalTab } from './claudeLauncherTypes';
import { configDirOf, sessionEnvironment } from './claudeSessionEnv';
import { type PreparedTabTools } from './claudeTabTools';
import { SerialByKey } from '../SerialByKey';

export type { ActiveClaudeAccount, ClaudeTerminalLaunch, ClaudeTerminalLauncherDeps, ClaudeTerminalTab } from './claudeLauncherTypes';

/**
 * Prepara a sessão tmux onde roda o Claude Code original (o terminal do Theia só anexa nela).
 * A sessão é própria do Claude, separada do terminal comum da aba, e guarda o processo vivo
 * mesmo que a view do Theia seja recarregada. O login continua sendo o do próprio CLI: só
 * apontamos CLAUDE_CONFIG_DIR para a pasta da conta ativa, sem ler nem repassar credenciais.
 */
export { buildClaudeCommand } from './claudeCommand';

const sessionOf = (tab: ClaudeTerminalTab): Pick<EnsureTerminalSessionRequest, 'sessionName' | 'workingDirectory' | 'tabIndex' | 'portOffset'> => ({
  sessionName: claudeSessionName(tab.tmuxSessionName),
  workingDirectory: tab.workspaceDirectory,
  tabIndex: tab.index,
  portOffset: tab.portOffset
});

export class ClaudeTerminalLauncher {
  private readonly sessionAccounts = new Map<string, string | null>();

  /** Dois preparos juntos da mesma aba encerrariam a mesma sessão ("can't find session"). */
  private readonly preparing = new SerialByKey();

  private beforeReplace: (tabId: string) => Promise<unknown> = async () => undefined;

  public constructor(private readonly deps: ClaudeTerminalLauncherDeps) {}

  /** Avisado antes de matar a sessão para recriá-la: quem está anexado solta antes (não é o CLI fechando). */
  public onBeforeReplace(listener: (tabId: string) => Promise<unknown>): void {
    this.beforeReplace = listener;
  }

  /**
   * `resume` (só com `restart`): o Claude novo volta à mesma conversa (`--continue`). `initialPrompt`
   * (aba do `open_tab`, comentário da Revisão): vale só nesta chamada; ↺ e retomada nunca o repetem.
   */
  public prepare(tab: ClaudeTerminalTab, restart = false, resume?: boolean, initialPrompt?: string): Promise<ClaudeTerminalLaunch> {
    return this.preparing.run(tab.tmuxSessionName, () => this.prepareSession(tab, restart, resume, initialPrompt));
  }

  private async prepareSession(tab: ClaudeTerminalTab, restart: boolean, resume?: boolean, initialPrompt?: string): Promise<ClaudeTerminalLaunch> {
    const claudeBin = await claudeBinFor(tab, this.deps.findClaudeBinary);
    const account = await this.deps.getActiveAccount(tab.tabId);
    const sessionName = claudeSessionName(tab.tmuxSessionName);
    // Se o Claude já saiu (sobrou só o shell), reabre com a config atual em vez de reanexar no shell.
    const relaunch = restart || (await this.claudeExited(tab.tmuxSessionName, sessionName));
    const born = await this.sessionBornNow(sessionName, relaunch);
    const prompt = claudePrompt(initialPrompt, born);
    if (relaunch) {
      await this.beforeReplace(tab.tabId);
    }
    const existed = await this.sessionPreexisted(sessionName, relaunch);
    const resumeNow = await this.shouldResume(tab.tmuxSessionName, sessionName, { relaunch, keepConversation: resume === true });
    const { command, tools, outdated } = await this.commandFor(tab, claudeBin, configDirOf(account), {
      resume: resumeNow,
      ...prompt.launch,
      ...(await this.conversationFlags(tab.tabId, sessionName, resumeNow))
    });

    await this.deps.terminalGateway.ensureSession({
      ...sessionOf(tab),
      command,
      ...sessionEnvironment(account)
    });
    await this.rememberLink(tab.tmuxSessionName);
    await this.rememberTools(tab.tabId, born ? tools : null);

    return {
      socketPath: this.deps.socketPath,
      sessionName,
      workingDirectory: tab.workspaceDirectory,
      accountLabel: this.rememberAccount(sessionName, existed ? null : (account?.label ?? null)),
      browserOutdated: await this.browserOutdated(tab.tabId, relaunch),
      claudeOutdated: outdated,
      toolsOutdated: await trackClaudeLaunch(this.deps.launches, tab.tabId, born),
      ...prompt.view
    };
  }

  /**
   * Troca o Claude parado por outro na mesma conversa e no mesmo painel do tmux (o terminal segue
   * anexado), mantendo a conta com que a sessão nasceu.
   */
  public async reopenInPlace(tab: ClaudeTerminalTab, configDir: string | null): Promise<void> {
    const claudeBin = await claudeBinFor(tab, this.deps.findClaudeBinary);
    const resumeId = (await this.deps.conversations?.get(tab.tabId).catch(() => null)) ?? null;
    const { command, tools } = await this.commandFor(tab, claudeBin, configDir, { resume: true, resumeId, sessionId: null });
    await this.deps.respawn?.({
      ...sessionOf(tab),
      command,
      // O resto do ambiente é o de quando a sessão nasceu.
      unsetEnvironment: configDir === null ? [] : ['ANTHROPIC_API_KEY']
    });
    await this.deps.launches?.write(tab.tabId, this.deps.launches.current).catch(() => undefined);
    await this.rememberTools(tab.tabId, tools);
  }

  /** Linha de comando do Claude da aba com o que vale agora (Ferramentas, MCP, memória, extensões). */
  private async commandFor(
    tab: ClaudeTerminalTab,
    claudeBin: string,
    configDir: string | null,
    conversation: ClaudeCommandOptions
  ): Promise<{ readonly command: SessionCommand; readonly tools: PreparedTabTools | null; readonly outdated: string | null }> {
    const settings = (await this.deps.getToolsSettings?.()) ?? DEFAULT_TOOLS_SETTINGS;
    const mcpConfig = (await this.deps.prepareMcpConfig?.(tab.tabId, { browser: settings.browserEnabled, browserLean: settings.browserLean })) ?? null;
    const cli = await this.cliOf(claudeBin);
    const tools = await this.prepareTools(tab, configDir);
    const command = buildClaudeCommand(claudeBin, mcpConfig, settings, {
      ...conversation,
      paramRules: cli.paramRules,
      cliSettings: await this.cliSettings(tab, tools),
      extraMcpConfig: tools?.mcpConfigFile ?? null
    });
    return { command, tools, outdated: cli.outdated };
  }

  /** Falha ao levar as extensões não impede o Claude de abrir (R55): abre com o que a conta já tem. */
  private async prepareTools(tab: ClaudeTerminalTab, configDir: string | null): Promise<PreparedTabTools | null> {
    return (await this.deps.tools?.prepare(tab, configDir).catch(() => null)) ?? null;
  }

  private async rememberTools(tabId: string, tools: PreparedTabTools | null): Promise<void> {
    if (tools) {
      await this.deps.tools?.launched(tabId, tools.fingerprint).catch(() => undefined);
    }
  }

  /** A sessão ainda não existe, ou vai ser trocada: o Claude nasce neste `ensureSession`. */
  private async sessionBornNow(sessionName: string, relaunch: boolean): Promise<boolean> {
    return relaunch || (await this.deps.sessionExists?.(sessionName)) !== true;
  }

  private async cliOf(claudeBin: string): Promise<ReturnType<typeof cliCapabilities>> {
    return cliCapabilities((await this.deps.readClaudeVersion?.(claudeBin)) ?? null);
  }

  /** Só o Claude que já estava aberto; falha ao varrer os processos não vira aviso. */
  private async browserOutdated(tabId: string, relaunch: boolean): Promise<boolean> {
    if (relaunch) {
      return false;
    }
    const stale = await this.deps.findTabsWithStaleBrowser?.().catch(() => null);
    return stale?.has(tabId) ?? false;
  }

  /**
   * Um só `--settings`: memória do projeto e hooks da aba. O que falhar fica de fora (sem a pasta
   * compartilhada, memória padrão da conta; sem hook, a Revisão ordena pela data do arquivo).
   */
  private async cliSettings({ workspaceDirectory, tabId }: ClaudeTerminalTab, tools: PreparedTabTools | null): Promise<Record<string, unknown> | null> {
    const [memoryDir, hooks] = await Promise.all([
      this.deps.prepareMemoryDirectory?.(workspaceDirectory).catch(() => null) ?? null,
      this.deps.prepareHooks?.(workspaceDirectory, tabId).catch(() => null) ?? null
    ]);
    const settings = { ...tools?.settings, ...(memoryDir ? { autoMemoryDirectory: memoryDir } : {}), ...(hooks ? { hooks } : {}) };
    return Object.keys(settings).length > 0 ? settings : null;
  }

  /** Só quando a sessão vai nascer agora: retoma a conversa que a hibernação ou um reinício do PC encerrou. */
  private async shouldResume(
    tabSessionName: string,
    sessionName: string,
    { relaunch, keepConversation }: { readonly relaunch: boolean; readonly keepConversation: boolean }
  ): Promise<boolean> {
    if ((await this.deps.sessionExists?.(sessionName)) === true) {
      return false;
    }
    if (keepConversation) {
      return true;
    }
    if (await this.deps.takeResume?.(tabSessionName)) {
      return true;
    }
    // ↺ e /exit pedem um Claude novo; só a sessão que sumiu sozinha (reinício do PC) volta à conversa.
    return !relaunch && ((await this.deps.resumeLinks?.isLinked(tabSessionName).catch(() => false)) ?? false);
  }

  /**
   * Só quando a sessão vai nascer: conversa nova ganha um id da aba (gravado já, o hook acompanha
   * `/clear`); retomada usa o id gravado. Falha ao ler ou gravar cai no `--continue` de antes.
   */
  private async conversationFlags(tabId: string, sessionName: string, resume: boolean): Promise<ConversationFlags> {
    if (!this.deps.conversations || (await this.deps.sessionExists?.(sessionName)) === true) {
      return { resumeId: null, sessionId: null };
    }
    const sessionId = this.deps.newSessionId?.() ?? crypto.randomUUID();
    if (resume) {
      return { resumeId: await this.deps.conversations.get(tabId).catch(() => null), sessionId };
    }
    await this.deps.conversations.set(tabId, sessionId).catch(() => undefined);
    return { resumeId: null, sessionId };
  }

  /** Falha ao gravar a marca não impede o Claude de abrir: só não volta sozinho depois de reiniciar. */
  private async rememberLink(tabSessionName: string): Promise<void> {
    await this.deps.resumeLinks?.mark(tabSessionName).catch(() => undefined);
  }

  private async claudeExited(tabSessionName: string, sessionName: string): Promise<boolean> {
    if (!this.deps.isClaudeRunning || (await this.deps.sessionExists?.(sessionName)) !== true) {
      return false;
    }
    return !(await this.deps.isClaudeRunning(tabSessionName).catch(() => true)); // na dúvida, a sessão fica
  }

  /** Reinicia a sessão se pedido; devolve se ela já existia antes (conta de origem desconhecida). */
  private async sessionPreexisted(sessionName: string, restart: boolean): Promise<boolean> {
    if (restart) {
      // Pedido explícito da pessoa: recria a sessão para usar a conta ativa agora.
      await this.deps.terminalGateway.killSession(sessionName);
      this.sessionAccounts.delete(sessionName);
      return false;
    }
    return !this.sessionAccounts.has(sessionName) && (await this.deps.sessionExists?.(sessionName)) === true;
  }

  /** Guarda a conta de cada sessão; sessão que já existia antes do app abrir fica "desconhecida". */
  private rememberAccount(sessionName: string, label: string | null): string | null {
    if (!this.sessionAccounts.has(sessionName)) {
      this.sessionAccounts.set(sessionName, label);
    }
    return this.sessionAccounts.get(sessionName) ?? null;
  }
}
