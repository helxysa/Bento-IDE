/**
 * Terminais que espelham os comandos do Claude, entre o main e a view do Theia de cada aba.
 * Só nome da sessão tmux e um título curto ("npm install"); a aba vem do remetente, no main.
 * Arquivo só do preload da view (o da janela não pode importar o mesmo módulo, FF-14).
 */
export const COMMAND_MIRROR_IPC_CHANNELS = {
  OPENED_EVENT: 'bento:command-mirror:opened',
  /** O main fechou um terminal de comando (limite por aba): a view tira a aba dele. */
  CLOSED_EVENT: 'bento:command-mirror:closed',
  LIST: 'bento:command-mirror:list',
  /** Fecha um terminal de comando (`sessionName`) ou todos os da aba (`null`). */
  CLOSE: 'bento:command-mirror:close',
  /** Histórico de comandos da aba (painel "Comandos"): lista e a saída gravada de um comando. */
  HISTORY_LIST: 'bento:command-mirror:history-list',
  HISTORY_OUTPUT: 'bento:command-mirror:history-output',
  /** Roda de novo um comando do histórico (id) num terminal de comando, na pasta original. */
  HISTORY_RERUN: 'bento:command-mirror:history-rerun',
  /** Marca ou desmarca "Religar sozinho" ({ entryId, on }); recusado nos perigosos. */
  HISTORY_AUTO_RESTART: 'bento:command-mirror:history-auto-restart',
  /** Um comando entrou no histórico: o painel atualiza a lista. */
  HISTORY_EVENT: 'bento:command-mirror:history-changed'
} as const;

/** `rodando`: gravado no início, o fim troca. `desligado`: rodava quando o computador desligou (R65). */
export type CommandHistoryStatus = 'rodando' | 'ok' | 'erro' | 'interrompido' | 'fim' | 'desligado';

/** Um comando do histórico da aba (sem a saída, que vem à parte). */
export interface CommandHistoryEntryDto {
  readonly id: string;
  /** Início, em ms desde a época. */
  readonly startedAt: number;
  readonly command: string;
  readonly cwd: string;
  readonly status: CommandHistoryStatus;
  /** Código de saída quando o Claude informou (`Exit code N`); 0 no sucesso. */
  readonly exitCode: number | null;
  readonly durationMs: number;
  /** A saída passou do limite e só o fim foi guardado. */
  readonly truncated: boolean;
  /** "Religar sozinho" depois de reiniciar o computador (nunca true se `canAutoRestart` recusa). */
  readonly autoRestart?: boolean;
  /** `canAutoRestart` aceita o comando (a marca fica desabilitada nos perigosos). */
  readonly autoRestartAllowed?: boolean;  /** `terminal`: digitado no terminal comum da aba (hook do shell, R71); ausente = comando do Claude. */
  readonly origin?: 'terminal';
}

export interface CommandMirrorSessionDto {
  readonly sessionName: string;
  readonly title: string;
}

/** Sessões abertas e o socket do tmux do Bento (para o terminal anexar). */
export interface CommandMirrorStateDto {
  readonly socketPath: string;
  readonly sessions: ReadonlyArray<CommandMirrorSessionDto>;
}

/** `window.bentoCommandMirror` na view do Theia de cada aba. */
export interface IdeCommandMirrorBridgeApi {
  onOpened(listener: (session: CommandMirrorSessionDto) => void): () => void;
  onClosed(listener: (sessionName: string) => void): () => void;
  list(): Promise<CommandMirrorStateDto | null>;
  close(sessionName: string | null): Promise<void>;
  historyList(): Promise<ReadonlyArray<CommandHistoryEntryDto>>;
  historyOutput(entryId: string): Promise<string | null>;
  onHistoryChanged(listener: () => void): () => void;
  historyRerun(entryId: string): Promise<boolean>;
  historyAutoRestart(entryId: string, on: boolean): Promise<boolean>;
}
