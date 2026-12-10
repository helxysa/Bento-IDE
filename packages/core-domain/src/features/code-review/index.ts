export { FileNotInDiffSummaryError } from './domain/CodeReviewErrors';
export {
  FileDiffStat,
  type FileChangeType,
  type FileReviewStatus,
  type FileDiffStatSnapshot,
  type FileTouch,
  type UnreviewableReason
} from './domain/FileDiffStat';
export {
  TurnDiffSummary,
  type TurnDiffSummarySnapshot
} from './domain/TurnDiffSummary';
export type {
  FileChangeSnapshot,
  DiffLineKind,
  DiffLineEntry,
  FileDiffDetail,
  LineDiffCalculator,
  FileTouchLog,
  WorktreeDiffGateway
} from './domain/CodeReviewPorts';

export { BuildTurnDiffSummaryUseCase } from './application/BuildTurnDiffSummaryUseCase';
export {
  ApplyFileReviewDecisionUseCase,
  type FileReviewAction,
  type ApplyFileReviewDecisionInput
} from './application/ApplyFileReviewDecisionUseCase';
export {
  CodeLineAnchor,
  InvalidCodeLineAnchorError,
  type CodeLineAnchorProps,
  type CodeLineAnchorSnapshot
} from './domain/CodeLineAnchor';
export {
  InlineDiscussionThread,
  EmptyDiscussionMessageError,
  type DiscussionAuthor,
  type DiscussionStatus,
  type DiscussionMessage,
  type InlineDiscussionThreadSnapshot
} from './domain/InlineDiscussionThread';
export { SendDiscussionToAgentUseCase } from './application/SendDiscussionToAgentUseCase';
export {
  DispatchBatchReviewUseCase,
  type BatchReviewPromptOutput
} from './application/DispatchBatchReviewUseCase';
