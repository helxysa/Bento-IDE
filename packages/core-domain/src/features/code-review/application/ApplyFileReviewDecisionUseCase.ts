import { type WorktreeDiffGateway } from '../domain/CodeReviewPorts';
import { type TurnDiffSummarySnapshot } from '../domain/TurnDiffSummary';
import { type BuildTurnDiffSummaryUseCase } from './BuildTurnDiffSummaryUseCase';

export type FileReviewAction = 'accept' | 'reject' | 'accept_all';

export interface ApplyFileReviewDecisionInput {
  readonly summaryId: string;
  readonly workspaceDirectory: string;
  readonly action: FileReviewAction;
  readonly relativePath?: string;
}

export class ApplyFileReviewDecisionUseCase {
  public constructor(
    private readonly worktreeDiffGateway: WorktreeDiffGateway,
    private readonly buildSummaryUseCase: BuildTurnDiffSummaryUseCase
  ) {}

  public async execute(
    input: ApplyFileReviewDecisionInput
  ): Promise<TurnDiffSummarySnapshot> {
    if (input.action === 'accept_all') {
      await this.worktreeDiffGateway.acceptAll(input.workspaceDirectory);
    } else if (input.action === 'accept' && input.relativePath) {
      await this.worktreeDiffGateway.acceptFile(input.workspaceDirectory, input.relativePath);
    } else if (input.action === 'reject' && input.relativePath) {
      await this.worktreeDiffGateway.rejectFile(input.workspaceDirectory, input.relativePath);
    }

    return this.buildSummaryUseCase.execute(input.summaryId, input.workspaceDirectory);
  }
}
