import { type FormEvent, useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { type InlineDiscussionThread } from '@bento/core-domain';
import { PillButton } from '../../../shared/ui';

export interface InlineDiscussionComposerProps {
  readonly filePath: string;
  readonly lineNumber: number;
  readonly onSubmit: (comment: string) => void;
  readonly onCancel: () => void;
}

export function InlineDiscussionComposer({
  filePath,
  lineNumber,
  onSubmit,
  onCancel
}: InlineDiscussionComposerProps) {
  const [comment, setComment] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (comment.trim().length === 0) {
      return;
    }
    onSubmit(comment);
    setComment('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="inline-discussion-composer"
      className="my-2 rounded-2xl border border-slate-700 bg-slate-900 p-3 font-sans text-slate-100"
    >
      <p className="mb-2 text-[11px] font-medium text-slate-400">
        Start Discussion • {filePath}:{lineNumber}
      </p>
      <textarea
        rows={2}
        autoFocus
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="Escreva uma dúvida ou pedido de ajuste para esta linha..."
        data-testid="inline-discussion-input"
        className="w-full resize-none rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-400"
      />
      <div className="mt-2 flex items-center justify-end gap-2">
        <PillButton
          variant="ghost"
          onClick={onCancel}
          className="px-3 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          Cancelar
        </PillButton>
        <PillButton
          type="submit"
          data-testid="inline-discussion-submit"
          className="bg-sky-500 px-3 py-1 text-xs text-slate-950 hover:bg-sky-400"
        >
          Adicionar discussão
        </PillButton>
      </div>
    </form>
  );
}

export interface InlineDiscussionThreadCardProps {
  readonly thread: InlineDiscussionThread;
  readonly onSendToAgent: () => void;
  readonly onResolve: () => void;
}

export function InlineDiscussionThreadCard({
  thread,
  onSendToAgent,
  onResolve
}: InlineDiscussionThreadCardProps) {
  const isResolved = thread.status === 'resolved';

  return (
    <div
      data-testid={`discussion-thread-${thread.anchor.startLine}`}
      className={`my-2 rounded-2xl border p-3 font-sans text-xs ${
        isResolved
          ? 'border-slate-800 bg-slate-900/50 text-slate-400'
          : 'border-sky-500/40 bg-slate-900 text-slate-100'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-semibold text-sky-300">
          {thread.anchor.formatRangeLabel()} • {isResolved ? 'Resolved' : 'Open'}
        </span>
        <div className="flex items-center gap-1.5">
          {!isResolved ? (
            <>
              <button
                type="button"
                onClick={onSendToAgent}
                data-testid={`discussion-send-${thread.anchor.startLine}`}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-sky-500 px-2.5 py-0.5 text-[11px] font-medium text-slate-950 hover:bg-sky-400"
              >
                <Send size={11} />
                <span>Enviar ao Claude</span>
              </button>
              <button
                type="button"
                onClick={onResolve}
                data-testid={`discussion-resolve-${thread.anchor.startLine}`}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-700 px-2.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800"
              >
                <CheckCircle2 size={11} />
                <span>Resolve</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {thread.messages.map((msg) => (
        <p key={msg.id} className="leading-relaxed">
          {msg.content}
        </p>
      ))}
    </div>
  );
}
