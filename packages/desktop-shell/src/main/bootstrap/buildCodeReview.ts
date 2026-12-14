import {
  ApplyFileReviewDecisionUseCase,
  BuildTurnDiffSummaryUseCase,
  claudeSessionName,
  type TaskTabRepository
} from '@bento/core-domain';
import { CHANGED_FILES_IPC_CHANNELS } from '../../shared/contracts/changed-files-ipc';
import {
  ChangedFilesFeed,
  CodeReviewIpcController,
  EnvironmentDiffAdapter,
  type FileTouchLogAdapter,
  GitWorktreeDiffAdapter,
  JsDiffLineCalculatorAdapter,
  SessionChangedFilesScanner
} from '../features/code-review';
import { type LruWebContentsViewPool, type TmuxCliSessionAdapter } from '../features/task-tabs';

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

export interface ChangedFilesFeedWiring {
  readonly taskTabRepo: TaskTabRepository;
  readonly terminalGateway: TmuxCliSessionAdapter;
  readonly viewPool: LruWebContentsViewPool;
}

/** Lista "Modificados" do Code: diff da aba ativa + worktrees que o Claude dela tocou fora. */
export function buildChangedFilesFeed(deps: ChangedFilesFeedWiring): ChangedFilesFeed {
  const scanner = new SessionChangedFilesScanner();
  return new ChangedFilesFeed({
    activeTarget: async () => {
      const tabId = deps.viewPool.activeTab;
      const tab = tabId ? await deps.taskTabRepo.findById(tabId) : null;
      if (!tab) {
        return null;
      }
      const sessionStartedAtMs = await deps.terminalGateway.sessionCreatedAtMs(claudeSessionName(tab.tmuxSessionName));
      return { tabId: tab.id, workspaceDirectory: tab.workspaceDirectory, sessionStartedAtMs };
    },
    scan: (scope) => scanner.scan(scope),
    publish: (tabId, files) => deps.viewPool.sendToTab(tabId, CHANGED_FILES_IPC_CHANNELS.CHANGED_EVENT, files)
  });
}
