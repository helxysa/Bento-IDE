import { useState } from 'react';
import { ChevronDown, ChevronRight, FileDiff } from 'lucide-react';
import { type TurnDiffSummarySnapshot } from '@bento/core-domain';
import { BAR_SEGMENT, BAR_SEGMENT_TONES, FOCUS_RING } from '../../../shared/ui';

export interface FilesChangedReviewCardProps {
  readonly summary: TurnDiffSummarySnapshot | null;
  readonly onOpenReview: () => void;
  /** Clique num arquivo da lista: abre na área de código. */
  readonly onOpenFile: (relativePath: string) => void;
  readonly onDropdownToggle?: (open: boolean) => void;
}

export function FilesChangedReviewCard({
  summary,
  onOpenReview,
  onOpenFile,
  onDropdownToggle
}: FilesChangedReviewCardProps) {
  const [expanded, setExpanded] = useState(false);

  if (!summary || summary.totalFiles === 0) {
    return null;
  }

  const close = () => {
    setExpanded(false);
    onDropdownToggle?.(false);
  };
  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    onDropdownToggle?.(next);
  };

  return (
    <div className="relative flex h-full shrink-0" data-testid="files-changed-review-card">
      <button
        type="button"
        onClick={toggleExpanded}
        title="Arquivos modificados"
        data-testid="review-card-expand-button"
        className={`${BAR_SEGMENT} ${BAR_SEGMENT_TONES[expanded ? 'active' : 'idle']} ${FOCUS_RING}`}
      >
        <span>{summary.totalFiles}</span>
        <span className="text-emerald-300/70" data-testid="review-total-additions">+{summary.totalAdditions}</span>
        <span className="text-rose-300/70" data-testid="review-total-deletions">−{summary.totalDeletions}</span>
        {expanded ? <ChevronDown size={12} strokeWidth={1.6} /> : <ChevronRight size={12} strokeWidth={1.6} />}
      </button>
      <button
        type="button"
        title="Revisar mudanças"
        aria-label="Revisar mudanças"
        onClick={() => {
          close();
          onOpenReview();
        }}
        data-testid="review-card-open-button"
        className={`${BAR_SEGMENT} ${BAR_SEGMENT_TONES.idle} ${FOCUS_RING}`}
      >
        <FileDiff size={12} strokeWidth={1.6} />
      </button>

      {expanded ? (
        <div
          data-testid="review-card-file-list"
          className="absolute right-0 top-full z-50 mt-1 w-80 overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] p-1 shadow-2xl"
        >
          <ul className="max-h-64 space-y-0.5 overflow-y-auto">
            {summary.files.map((file) => (
              <li key={file.relativePath}>
                <button
                  type="button"
                  data-testid={`review-file-item-${file.relativePath}`}
                  onClick={() => {
                    close();
                    onOpenFile(file.relativePath);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] hover:bg-white/[0.06]"
                >
                  <span className="truncate text-zinc-300">{file.relativePath}</span>
                  <span className="flex shrink-0 gap-1.5">
                    <span className="text-emerald-300/70">+{file.additions}</span>
                    <span className="text-rose-300/70">−{file.deletions}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
