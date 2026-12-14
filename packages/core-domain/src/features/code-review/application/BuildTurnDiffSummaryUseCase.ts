import {
  type FileDiffDetail,
  type FileTouchLog,
  type LineDiffCalculator,
  type WorktreeDiffGateway
} from '../domain/CodeReviewPorts';
import { type FileTouch } from '../domain/FileDiffStat';
import { TurnDiffSummary, type TurnDiffSummarySnapshot } from '../domain/TurnDiffSummary';

export class BuildTurnDiffSummaryUseCase {
  public constructor(
    private readonly worktreeDiffGateway: WorktreeDiffGateway,
    private readonly lineDiffCalculator: LineDiffCalculator,
    private readonly touchLog?: FileTouchLog
  ) {}

  public async execute(
    summaryId: string,
    workspaceDirectory: string
  ): Promise<TurnDiffSummarySnapshot> {
    const [changed, branchName, touches] = await Promise.all([
      this.worktreeDiffGateway.listChangedFiles(workspaceDirectory),
      this.worktreeDiffGateway.currentBranch(workspaceDirectory),
      this.readTouches(workspaceDirectory)
    ]);
    // Binário não tem diff de texto para revisar: fica fora da lista (o "aceitar tudo" ainda o inclui).
    const snapshots = changed.filter((snapshot) => snapshot.unreviewable !== 'binary');
    if (changed.length === 0 && touches.size > 0) {
      await this.touchLog?.clear(workspaceDirectory);
    }
    const stats = snapshots.map((snapshot) =>
      this.lineDiffCalculator.computeFileStat(snapshot).withTouch(touches.get(snapshot.relativePath))
    );
    const summary = TurnDiffSummary.create(summaryId, stats);
    return summary.toSnapshot(branchName);
  }

  /** Sem registro (ou falha ao ler), a lista segue só pela data de modificação. */
  private async readTouches(workspaceDirectory: string): Promise<ReadonlyMap<string, FileTouch>> {
    return (await this.touchLog?.read(workspaceDirectory).catch(() => null)) ?? new Map();
  }

  public async getFileDetail(
    workspaceDirectory: string,
    relativePath: string
  ): Promise<FileDiffDetail | null> {
    const snapshot = await this.worktreeDiffGateway.getFileChange(
      workspaceDirectory,
      relativePath
    );
    if (!snapshot) {
      return null;
    }
    const stat = this.lineDiffCalculator.computeFileStat(snapshot);
    const lines = this.lineDiffCalculator.computeFileLines(snapshot);
    return { stat: stat.toSnapshot(), lines };
  }
}
