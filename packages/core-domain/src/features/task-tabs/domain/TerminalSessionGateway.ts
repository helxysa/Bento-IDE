export interface EnsureTerminalSessionRequest {
  readonly sessionName: string;
  readonly workingDirectory: string;
  readonly tabIndex: number;
  readonly portOffset: number;
  /** Variáveis definidas só nesta sessão (ex.: CLAUDE_CONFIG_DIR). */
  readonly environment?: Readonly<Record<string, string>>;
  /** Variáveis removidas do ambiente do comando inicial. */
  readonly unsetEnvironment?: ReadonlyArray<string>;
  /** Comando inicial da sessão; ausente = shell padrão do tmux. */
  readonly command?: string;
  /** Ao sair o comando, a tela fica com a saída e sem processo nenhum (`remain-on-exit` do tmux). */
  readonly keepOutputOnExit?: boolean;
}

export interface TerminalSessionGateway {
  ensureSession(request: EnsureTerminalSessionRequest): Promise<void>;
  /** Encerra a sessão e todos os processos dela (MCPs inclusos). */
  killSession(sessionName: string): Promise<void>;
  /** Nomes de todas as sessões existentes. */
  listSessions(): Promise<ReadonlyArray<string>>;
}
