/**
 * Canal do main para a view do Theia de cada aba: arquivos alterados na sessão (diff da pasta da
 * aba e das worktrees que o Claude tocou fora dela). Só caminhos; nada de conteúdo.
 * Arquivo só do preload da view (o da janela não pode importar o mesmo módulo, FF-14).
 */
export const CHANGED_FILES_IPC_CHANNELS = {
  CHANGED_EVENT: 'bento:changed-files:changed'
} as const;

export type ChangedFileStatus = 'created' | 'modified' | 'deleted';

export interface ChangedFileDto {
  /** Caminho absoluto no disco. */
  readonly path: string;
  /** Caminho mostrado na lista (relativo à pasta da aba ou à worktree). */
  readonly label: string;
  /** Vazio = pasta da aba; senão o nome da worktree de fora em que o Claude mexeu. */
  readonly group: string;
  readonly status: ChangedFileStatus;
}

/** `window.bentoChangedFiles` na view do Theia de cada aba. */
export interface IdeChangedFilesBridgeApi {
  onChange(listener: (files: ReadonlyArray<ChangedFileDto>) => void): () => void;
}
