import { Entity, err, ok, type Result } from '../../../shared';
import { FileNotInDiffSummaryError } from './CodeReviewErrors';
import {
  FileDiffStat,
  type FileDiffStatSnapshot,
  type FileReviewStatus
} from './FileDiffStat';

export interface TurnDiffSummarySnapshot {
  readonly id: string;
  readonly files: ReadonlyArray<FileDiffStatSnapshot>;
  readonly totalFiles: number;
  readonly totalAdditions: number;
  readonly totalDeletions: number;
  readonly pendingCount: number;
  /** Branch do worktree revisado. */
  readonly branchName: string | null;
}

/**
 * Ordem da lista: primeiro os arquivos que o Claude tocou, pela primeira vez que tocou (o número
 * ao lado de cada um); depois os de origem desconhecida, do mais antigo ao mais recente.
 * Empates mantêm a ordem de chegada (sort é estável).
 */
function compareTouchOrder(a: FileDiffStat, b: FileDiffStat): number {
  if (a.firstTouchedAtMs !== null && b.firstTouchedAtMs !== null) {
    return a.firstTouchedAtMs - b.firstTouchedAtMs;
  }
  if (a.firstTouchedAtMs !== null || b.firstTouchedAtMs !== null) {
    return a.firstTouchedAtMs !== null ? -1 : 1;
  }
  return a.modifiedAtMs - b.modifiedAtMs;
}

export class TurnDiffSummary extends Entity<string> {
  private readonly _files: FileDiffStat[];

  private constructor(id: string, files: ReadonlyArray<FileDiffStat>) {
    super(id);
    this._files = [...files].sort(compareTouchOrder);
  }

  public static create(id: string, files: ReadonlyArray<FileDiffStat>): TurnDiffSummary {
    return new TurnDiffSummary(id, files);
  }

  public get files(): ReadonlyArray<FileDiffStat> {
    return [...this._files];
  }

  public get totalFiles(): number {
    return this._files.length;
  }

  public get totalAdditions(): number {
    return this._files.reduce((sum, file) => sum + file.additions, 0);
  }

  public get totalDeletions(): number {
    return this._files.reduce((sum, file) => sum + file.deletions, 0);
  }

  public get pendingCount(): number {
    return this._files.filter((file) => file.status === 'pending').length;
  }

  public acceptFile(relativePath: string): Result<FileDiffStat, FileNotInDiffSummaryError> {
    return this.updateFileStatus(relativePath, 'accepted');
  }

  public rejectFile(relativePath: string): Result<FileDiffStat, FileNotInDiffSummaryError> {
    return this.updateFileStatus(relativePath, 'rejected');
  }

  public acceptAll(): void {
    for (let index = 0; index < this._files.length; index += 1) {
      const current = this._files[index];
      if (current && current.status === 'pending') {
        this._files[index] = current.withStatus('accepted');
      }
    }
  }

  public toSnapshot(branchName: string | null = null): TurnDiffSummarySnapshot {
    return {
      id: this.id,
      files: this._files.map((file) => file.toSnapshot()),
      totalFiles: this.totalFiles,
      totalAdditions: this.totalAdditions,
      totalDeletions: this.totalDeletions,
      pendingCount: this.pendingCount,
      branchName
    };
  }

  private updateFileStatus(
    relativePath: string,
    status: FileReviewStatus
  ): Result<FileDiffStat, FileNotInDiffSummaryError> {
    const index = this._files.findIndex((file) => file.relativePath === relativePath);
    if (index === -1) {
      return err(new FileNotInDiffSummaryError(relativePath));
    }
    const existing = this._files[index];
    if (!existing) {
      return err(new FileNotInDiffSummaryError(relativePath));
    }
    const updated = existing.withStatus(status);
    this._files[index] = updated;
    return ok(updated);
  }
}
