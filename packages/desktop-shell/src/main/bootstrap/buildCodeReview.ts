import { ApplyFileReviewDecisionUseCase, BuildTurnDiffSummaryUseCase } from '@bento/core-domain';
import {
  CodeReviewIpcController,
  EnvironmentDiffAdapter,
  type FileTouchLogAdapter,
  GitWorktreeDiffAdapter,
  JsDiffLineCalculatorAdapter
} from '../features/code-review';

/** Revisão de código: resumo do diff do turno e decisão por arquivo. */
export function buildCodeReview(touchLog: FileTouchLogAdapter): CodeReviewIpcController {
  const worktreeDiffGateway = new EnvironmentDiffAdapter(new GitWorktreeDiffAdapter());
  const buildSummary = new BuildTurnDiffSummaryUseCase(
    worktreeDiffGateway,
    new JsDiffLineCalculatorAdapter(),
    touchLog
  );
  return new CodeReviewIpcController({
    buildSummary,
    applyDecision: new ApplyFileReviewDecisionUseCase(worktreeDiffGateway, buildSummary)
  });
}
