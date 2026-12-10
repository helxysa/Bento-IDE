import { useState } from 'react';
import { ChevronDown, ChevronRight, FileDiff } from 'lucide-react';
import { type TurnDiffSummarySnapshot } from '@bento/core-domain';
import { FOCUS_RING, HIT_AREA_ICON, HIT_AREA_SMALL } from '../../../shared/ui';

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
    <div className="relative shrink-0" data-testid="files-changed-review-card">
      <div className="flex h-6 shrink-0 items-center gap-2 rounded-md border border-white/[0.08] bg-white/[0.04] pl-2.5 pr-1 text-[11px]">
        <button
          type="button"
          onClick={toggleExpanded}
          data-testid="review-card-expand-button"
          className={`flex h-6 cursor-pointer items-center gap-1.5 rounded-md text-zinc-400 hover:text-zinc-200 ${HIT_AREA_ICON} ${FOCUS_RING}`}
        >
          <span className="font-medium">{summary.totalFiles}</span>
          <span className="text-emerald-300/70" data-testid="review-total-additions">+{summary.totalAdditions}</span>
          <span className="text-rose-300/70" data-testid="review-total-deletions">−{summary.totalDeletions}</span>
          {expanded ? <ChevronDown size={12} strokeWidth={1.6} /> : <ChevronRight size={12} strokeWidth={1.6} />}
        </button>
        <button
          type="button"
          title="Revisar mudanças"
          onClick={() => {
            close();
            onOpenReview();
          }}
          data-testid="review-card-open-button"
          className={`inline-flex h-5 cursor-pointer items-center rounded-md border border-white/[0.08] bg-white/[0.06] px-1.5 text-zinc-300 hover:bg-white/[0.12] ${HIT_AREA_SMALL} ${FOCUS_RING}`}
        >
          <FileDiff size={11} strokeWidth={1.6} />
        </button>
      </div>

      {expanded ? (
        <div
          data-testid="review-card-file-list"
          className="absolute right-0 top-8 z-50 w-80 overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] p-1 shadow-2xl"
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
