import { type CodeReviewControllerState } from '../hooks/useCodeReviewController';
import { useInlineDiscussions } from '../hooks/useInlineDiscussions';
import { DiffBody } from './DiffBody';
import { ReviewActions } from './ReviewActions';
import { ReviewFileList } from './ReviewFileList';
import { ReviewStatusLine } from './ReviewStatusLine';

export interface DiffReviewModalProps {
  readonly controller: CodeReviewControllerState;
  readonly onDispatchPromptToChat?: (prompt: string) => void;
}

export function DiffReviewModal({
  controller,
  onDispatchPromptToChat
}: DiffReviewModalProps) {
  const discussions = useInlineDiscussions();

  if (!controller.reviewOpen || !controller.summary) {
    return null;
  }

  const activeFile = controller.selectedFilePath;

  const handleBatchReview = () => {
    const prompt = discussions.buildBatchPrompt();
    if (!prompt || !onDispatchPromptToChat) {
      return;
    }
    controller.closeReview();
    onDispatchPromptToChat(prompt);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Revisão de alterações"
      data-testid="diff-review-modal"
      onClick={controller.closeReview}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex h-[min(84vh,calc(100vh-2rem))] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] text-[11px] shadow-2xl"
      >
        <ReviewStatusLine branchName={controller.summary.branchName} />

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-1.5">
          <span className="truncate text-zinc-300">
            <span className="font-mono">{activeFile ?? 'nenhum arquivo selecionado'}</span>
            <span className="ml-3 text-zinc-500">
              {controller.summary.totalFiles} arquivo(s){' '}
              <span className="text-emerald-300/70">+{controller.summary.totalAdditions}</span>{' '}
              <span className="text-rose-300/70">−{controller.summary.totalDeletions}</span>
            </span>
          </span>

          <ReviewActions
            controller={controller}
            activeFile={activeFile}
            batchCount={onDispatchPromptToChat ? discussions.openCount : 0}
            onBatch={handleBatchReview}
          />
        </div>

        <div className="flex min-h-0 flex-1">
          <ReviewFileList controller={controller} activeFile={activeFile} />
          <section className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div
              key={activeFile ?? 'nenhum'}
              className="m-2 flex-1 overflow-auto rounded-md border border-white/[0.08] p-3 font-mono text-xs leading-5 text-zinc-300"
            >
              {controller.loadingDiff && !controller.fileDiff ? (
                <p className="text-slate-400">Calculando diff...</p>
              ) : !controller.fileDiff || !activeFile ? (
                <p className="text-slate-400">Selecione um arquivo para revisar.</p>
              ) : (
                <DiffBody
                  fileDiff={controller.fileDiff}
                  activeFile={activeFile}
                  discussions={discussions}
                  onSendThread={(prompt) => {
                    if (onDispatchPromptToChat) {
                      controller.closeReview();
                      onDispatchPromptToChat(prompt);
                    }
                  }}
                />
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
