import { Check, CheckCheck, X } from 'lucide-react';
import { type ReactNode } from 'react';
import { FOCUS_RING, HIT_AREA_ICON } from '../../../shared/ui';
import { type CodeReviewControllerState } from '../hooks/useCodeReviewController';

export function IconAction(props: {
  readonly label: string;
  readonly testId: string;
  readonly className: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={props.label}
      aria-label={props.label}
      data-testid={props.testId}
      onClick={props.onClick}
      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.09] active:bg-white/[0.12] ${HIT_AREA_ICON} ${FOCUS_RING} ${props.className}`}
    >
      {props.children}
    </button>
  );
}

export interface ReviewActionsProps {
  readonly controller: CodeReviewControllerState;
  readonly activeFile: string | null;
  readonly batchCount: number;
  readonly onBatch: () => void;
}

/** Ações da revisão só com símbolos e cores baixas; alvo de 32 px e espaço entre eles (gap-2). */
export function ReviewActions({ controller, activeFile, batchCount, onBatch }: ReviewActionsProps) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {batchCount > 0 ? (
        <button
          type="button"
          data-testid="diff-batch-review-button"
          onClick={onBatch}
          className={`h-6 cursor-pointer rounded-md border border-white/[0.08] bg-white/[0.04] px-2 text-zinc-400 hover:bg-white/[0.09] ${HIT_AREA_ICON} ${FOCUS_RING}`}
        >
          lote ({batchCount})
        </button>
      ) : null}
      {activeFile ? (
        <>
          <IconAction label="Rejeitar" testId="diff-reject-file-button" className="text-rose-300/70" onClick={() => void controller.rejectFile(activeFile)}>
            <X size={12} strokeWidth={1.6} />
          </IconAction>
          <IconAction label="Aceitar" testId="diff-accept-file-button" className="text-emerald-300/70" onClick={() => void controller.acceptFile(activeFile)}>
            <Check size={12} strokeWidth={1.6} />
          </IconAction>
        </>
      ) : null}
      <IconAction label="Aceitar tudo" testId="diff-accept-all-button" className="text-violet-300/80" onClick={() => void controller.acceptAll()}>
        <CheckCheck size={12} strokeWidth={1.6} />
      </IconAction>
      <button
        type="button"
        aria-label="Fechar revisão"
        onClick={controller.closeReview}
        className={`h-6 w-6 cursor-pointer rounded-md text-zinc-500 hover:text-zinc-100 ${HIT_AREA_ICON} ${FOCUS_RING}`}
      >
        ✕
      </button>
    </div>
  );
}
