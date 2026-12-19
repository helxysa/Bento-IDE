/**
 * Canal do main para a view do Theia de cada aba: arquivos alterados na sessão (diff da pasta da
 * aba e das worktrees que o Claude tocou fora dela). A lista leva só caminhos; o conteúdo no último
 * commit vem por pedido da view, só de arquivo da lista.
 * Arquivo só do preload da view (o da janela não pode importar o mesmo módulo, FF-14).
 */
export const CHANGED_FILES_IPC_CHANNELS = {
  CHANGED_EVENT: 'bento:changed-files:changed',
  /** View pede o conteúdo no último commit de um arquivo da lista (verde e vermelho no editor). */
  BASE_CONTENT: 'bento:changed-files:base-content'
} as const;

/** `committed`: fora da aba, já commitado pelo Claude dela na branch daquela worktree. */
export type ChangedFileStatus = 'created' | 'modified' | 'deleted' | 'committed';

export interface ChangedFileDto {
  /** Caminho absoluto no disco. */
  readonly path: string;
  /** Caminho mostrado na lista (relativo à pasta da aba ou à worktree). */
  readonly label: string;
  /** Vazio = pasta da aba; senão a worktree de fora e a branch ("worktrees/FL-1 · fix/x") ou "fora de git". */
  readonly group: string;
  readonly status: ChangedFileStatus;
}

/** `window.bentoChangedFiles` na view do Theia de cada aba. */
export interface IdeChangedFilesBridgeApi {
  onChange(listener: (files: ReadonlyArray<ChangedFileDto>) => void): () => void;
  /** Texto do arquivo no último commit; null se não der para comparar. Só arquivos da lista. */
  baseContent(path: string): Promise<string | null>;
}
