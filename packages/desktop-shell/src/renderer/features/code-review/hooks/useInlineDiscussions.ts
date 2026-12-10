import { useCallback, useMemo, useState } from 'react';
import {
  CodeLineAnchor,
  DispatchBatchReviewUseCase,
  InlineDiscussionThread,
  SendDiscussionToAgentUseCase
} from '@bento/core-domain';

export interface DiscussionComposerTarget {
  readonly filePath: string;
  readonly lineNumber: number;
  readonly rowIndex: number;
  readonly snippet: string;
}

export interface InlineDiscussionsState {
  readonly threads: ReadonlyArray<InlineDiscussionThread>;
  readonly openCount: number;
  readonly composerTarget: DiscussionComposerTarget | null;
  readonly openComposer: (target: DiscussionComposerTarget) => void;
  readonly closeComposer: () => void;
  readonly createThread: (commentText: string) => InlineDiscussionThread | null;
  readonly resolveThread: (threadId: string) => void;
  readonly formatSingleThread: (thread: InlineDiscussionThread) => string;
  readonly buildBatchPrompt: () => string;
}

const singleUseCase = new SendDiscussionToAgentUseCase();
const batchUseCase = new DispatchBatchReviewUseCase(singleUseCase);

export function useInlineDiscussions(): InlineDiscussionsState {
  const [threads, setThreads] = useState<ReadonlyArray<InlineDiscussionThread>>([]);
  const [composerTarget, setComposerTarget] = useState<DiscussionComposerTarget | null>(null);

  const openComposer = useCallback((target: DiscussionComposerTarget) => {
    setComposerTarget(target);
  }, []);

  const closeComposer = useCallback(() => {
    setComposerTarget(null);
  }, []);

  const createThread = useCallback(
    (commentText: string): InlineDiscussionThread | null => {
      if (!composerTarget) {
        return null;
      }
      const anchorResult = CodeLineAnchor.create({
        filePath: composerTarget.filePath,
        startLine: composerTarget.lineNumber,
        endLine: composerTarget.lineNumber,
        selectedSnippet: composerTarget.snippet
      });
      if (!anchorResult.ok) {
        return null;
      }

      const id = `disc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const threadResult = InlineDiscussionThread.create({
        id,
        anchor: anchorResult.value,
        firstMessageId: `msg-${id}`,
        firstMessageContent: commentText
      });
      if (!threadResult.ok) {
        return null;
      }

      setThreads((prev) => [...prev, threadResult.value]);
      setComposerTarget(null);
      return threadResult.value;
    },
    [composerTarget]
  );

  const resolveThread = useCallback((threadId: string) => {
    setThreads((prev) =>
      prev.map((thread) => {
        if (thread.id === threadId) {
          thread.resolve();
        }
        return thread;
      })
    );
  }, []);

  const formatSingleThread = useCallback(
    (thread: InlineDiscussionThread) => singleUseCase.execute(thread),
    []
  );

  const buildBatchPrompt = useCallback(
    () => batchUseCase.execute(threads).prompt,
    [threads]
  );

  const openCount = useMemo(
    () => threads.filter((thread) => thread.status === 'open').length,
    [threads]
  );

  return {
    threads,
    openCount,
    composerTarget,
    openComposer,
    closeComposer,
    createThread,
    resolveThread,
    formatSingleThread,
    buildBatchPrompt
  };
}
