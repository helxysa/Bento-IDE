import { Plus } from 'lucide-react';
import { FOCUS_RING, HIT_AREA_GUTTER } from '../../../shared/ui';
import {
  type DiffLineEntry,
  type InlineDiscussionThread
} from '@bento/core-domain';
import {
  InlineDiscussionComposer,
  InlineDiscussionThreadCard
} from './InlineDiscussionWidget';

export interface DiffLineRowProps {
  readonly line: DiffLineEntry;
  readonly lineNumber: number;
  readonly activeFile: string | null;
  readonly isComposingHere: boolean;
  readonly lineThreads: ReadonlyArray<InlineDiscussionThread>;
  readonly onOpenComposer: () => void;
  readonly onCancelComposer: () => void;
  readonly onCreateThread: (comment: string) => void;
  readonly onResolveThread: (threadId: string) => void;
  readonly onSendThreadToAgent: (thread: InlineDiscussionThread) => void;
}

const LINE_STYLE_MAP = {
  added: { bg: 'bg-emerald-500/15 text-emerald-200', prefix: '+' },
  removed: { bg: 'bg-rose-500/15 text-rose-200', prefix: '-' },
  context: { bg: 'text-slate-300', prefix: ' ' }
} as const;

export function DiffLineRow({
  line,
  lineNumber,
  activeFile,
  isComposingHere,
  lineThreads,
  onOpenComposer,
  onCancelComposer,
  onCreateThread,
  onResolveThread,
  onSendThreadToAgent
}: DiffLineRowProps) {
  const { bg, prefix } = LINE_STYLE_MAP[line.kind];

  return (
    <div>
      <div className={`group flex items-center gap-3 px-2 ${bg}`}>
        {activeFile ? (
          <button
            type="button"
            aria-label={`Start Discussion na linha ${lineNumber}`}
            data-testid={`gutter-discuss-line-${lineNumber}`}
            onClick={onOpenComposer}
            className={`inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sky-500/20 text-sky-300 opacity-40 transition-opacity hover:bg-sky-500 hover:text-slate-950 focus-visible:opacity-100 group-hover:opacity-100 ${HIT_AREA_GUTTER} ${FOCUS_RING}`}
          >
            <Plus size={11} />
          </button>
        ) : null}
        <span className="w-7 shrink-0 select-none text-right text-slate-500">
          {line.oldLineNumber ?? ''}
        </span>
        <span className="w-7 shrink-0 select-none text-right text-slate-500">
          {line.newLineNumber ?? ''}
        </span>
        <span className="w-3 shrink-0 select-none">{prefix}</span>
        <span className="whitespace-pre">{line.content}</span>
      </div>

      {isComposingHere && activeFile ? (
        <InlineDiscussionComposer
          filePath={activeFile}
          lineNumber={lineNumber}
          onSubmit={onCreateThread}
          onCancel={onCancelComposer}
        />
      ) : null}

      {lineThreads.map((thread) => (
        <InlineDiscussionThreadCard
          key={thread.id}
          thread={thread}
          onResolve={() => onResolveThread(thread.id)}
          onSendToAgent={() => onSendThreadToAgent(thread)}
        />
      ))}
    </div>
  );
}
