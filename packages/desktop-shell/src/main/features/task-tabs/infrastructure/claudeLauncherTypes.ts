import { type TerminalSessionGateway, type ToolsSettingsDto } from '@bento/core-domain';
import { type ClaudeLaunchStamps } from './claudeLaunchStamp';
import { type ClaudeTabTools } from './claudeTabTools';
import { type SessionTerminals } from './SessionTerminals';

export interface ClaudeTerminalTab {
  readonly tabId: string;
  readonly tmuxSessionName: string;
  readonly workspaceDirectory: string;
  readonly index: number;
  readonly portOffset: number;
}

export interface ActiveClaudeAccount {
  readonly label: string;
  readonly authKind: 'oauth_cli' | 'api_token';
  readonly configDir: string | null;
}

export interface ClaudeTerminalLaunch {
  readonly socketPath: string;
  readonly sessionName: string;
  readonly workingDirectory: string;
  /** Conta com que a sessão do Claude foi iniciada; null se não dá para saber. */
  readonly accountLabel: string | null;
  /** O Claude que já estava aberto usa um navegador (bento-browser) de uma versão do Bento que saiu do disco. */
  readonly browserOutdated: boolean;
  /** Versão do Claude Code mais velha que a mínima (`MIN_CLAUDE_VERSION`); null se está em dia ou é desconhecida. */
  readonly claudeOutdated: string | null;
  /** O Claude que já estava aberto nasceu com outro catálogo do bento-ide: a versão do Bento de então (R75). */
  readonly toolsOutdated: string | null;
  /** Pedido para o Claude que já estava aberto, pronto para o terminal; o que nasce agora já abre com ele. */
  readonly paste?: string;
}

export interface ClaudeTerminalLauncherDeps {
  readonly terminalGateway: Pick<TerminalSessionGateway, 'ensureSession' | 'killSession'>;
  /** Diz se a sessão tmux já existe (para saber com qual conta ela nasceu). */
  readonly sessionExists?: (sessionName: string) => Promise<boolean>;
  readonly socketPath: string;
  readonly findClaudeBinary: () => Promise<string | null>;
  /** `claude --version` do binário (null = não deu para ler: sem regras por parâmetro, sem aviso). */
  readonly readClaudeVersion?: (claudeBin: string) => Promise<string | null>;
  /** Conta do workspace da aba (que pode não ser o da tela: aba aberta em segundo plano). */
  readonly getActiveAccount: (tabId: string) => Promise<ActiveClaudeAccount | null>;
  /** Escreve o arquivo de config MCP da aba e devolve o caminho; null = sem MCP. */
  readonly prepareMcpConfig?: (tabId: string, options: { readonly browser: boolean; readonly browserLean?: boolean }) => Promise<string | null>;
  /** Escolhas da tela "Ferramentas", lidas a cada abertura do Claude. */
  readonly getToolsSettings?: () => Promise<ToolsSettingsDto>;
  /** Troca o processo do painel sem fechar a sessão (reabrir sozinho). */
  readonly respawn?: SessionTerminals['respawn'];
  /** Diz se o processo `claude` ainda roda na sessão da aba (nome sem o sufixo _claude). */
  readonly isClaudeRunning?: (tabSessionName: string) => Promise<boolean>;
  /** Pasta de memória do Claude compartilhada pelo projeto (todas as abas e contas); null = a padrão. */
  readonly prepareMemoryDirectory?: (workspaceDirectory: string) => Promise<string | null>;
  /** Hooks oficiais da aba (registro dos arquivos tocados, para a ordem da Revisão); null = sem. */
  readonly prepareHooks?: (workspaceDirectory: string, tabId: string) => Promise<Record<string, unknown> | null>;
  /** Diz (uma vez) se o Claude da aba foi encerrado por ociosidade: reabre com `--continue`. */
  readonly takeResume?: (tabSessionName: string) => Promise<boolean>;
  /** Abas cujo MCP do navegador roda de arquivos que sumiram (Bento atualizado com o Claude aberto). */
  readonly findTabsWithStaleBrowser?: () => Promise<ReadonlySet<string>>;
  /** Abas com conversa aberta pelo Bento: sem a sessão tmux (reinício do PC), voltam com `--continue`. */
  readonly resumeLinks?: {
    readonly mark: (tabSessionName: string) => Promise<void>;
    readonly isLinked: (tabSessionName: string) => Promise<boolean>;
  };
  /** Conversa de cada aba: abre com `--session-id` e retoma com `--resume` (sem: `--continue` da pasta). */
  readonly conversations?: {
    readonly get: (tabId: string) => Promise<string | null>;
    readonly set: (tabId: string, sessionId: string) => Promise<void>;
  };
  readonly newSessionId?: () => string;
  /** Com que Bento (e catálogo do MCP) o Claude de cada aba nasceu. */
  readonly launches?: ClaudeLaunchStamps;
  /** Plugins, skills e MCPs da pessoa e do projeto levados para a conta e para a aba (R81). */
  readonly tools?: ClaudeTabTools;
}
