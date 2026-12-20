/**
 * Terminais que espelham os comandos do Claude, entre o main e a view do Theia de cada aba.
 * Só nome da sessão tmux e um título curto ("npm install"); a aba vem do remetente, no main.
 * Arquivo só do preload da view (o da janela não pode importar o mesmo módulo, FF-14).
 */
export const COMMAND_MIRROR_IPC_CHANNELS = {
  OPENED_EVENT: 'bento:command-mirror:opened',
  LIST: 'bento:command-mirror:list',
  /** Fecha um terminal de comando (`sessionName`) ou todos os da aba (`null`). */
  CLOSE: 'bento:command-mirror:close'
} as const;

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
  list(): Promise<CommandMirrorStateDto | null>;
  close(sessionName: string | null): Promise<void>;
}
