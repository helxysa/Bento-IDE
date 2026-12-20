import { type FileChangeType, type FileDiffStat, type FileTouch, type UnreviewableReason } from './FileDiffStat';

export interface FileChangeSnapshot {
  readonly relativePath: string;
  readonly changeType: FileChangeType;
  readonly beforeContent: string;
  readonly afterContent: string;
  readonly modifiedAtMs: number;
  /** Binário (fica fora da Revisão) ou grande demais (entra na lista, sem diff de texto). */
  readonly unreviewable?: UnreviewableReason | null;
}

export type DiffLineKind = 'context' | 'added' | 'removed';

export interface DiffLineEntry {
  readonly kind: DiffLineKind;
  readonly content: string;
  readonly oldLineNumber: number | null;
  readonly newLineNumber: number | null;
}

export interface FileDiffDetail {
  readonly stat: ReturnType<FileDiffStat['toSnapshot']>;
  readonly lines: ReadonlyArray<DiffLineEntry>;
}

export interface LineDiffCalculator {
  computeFileStat(snapshot: FileChangeSnapshot): FileDiffStat;
  computeFileLines(snapshot: FileChangeSnapshot): ReadonlyArray<DiffLineEntry>;
}

/** Registro de arquivos tocados pelo Claude por pasta de aba (caminho relativo → toque). */
export interface FileTouchLog {
  read(workspaceDirectory: string): Promise<ReadonlyMap<string, FileTouch>>;
  /** Worktree sem mudanças: começa uma sessão nova de revisão. */
  clear(workspaceDirectory: string): Promise<void>;
}

export interface WorktreeDiffGateway {
  listChangedFiles(workspaceDirectory: string): Promise<ReadonlyArray<FileChangeSnapshot>>;
  getFileChange(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<FileChangeSnapshot | null>;
  acceptFile(workspaceDirectory: string, relativePath: string): Promise<void>;
  rejectFile(workspaceDirectory: string, relativePath: string): Promise<void>;
  acceptAll(workspaceDirectory: string): Promise<void>;
  /** Nome da branch em que o worktree está; `null` se for HEAD solto ou não for repositório. */
  currentBranch(workspaceDirectory: string): Promise<string | null>;
}
