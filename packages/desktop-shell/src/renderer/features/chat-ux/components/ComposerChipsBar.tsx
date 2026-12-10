import { Paperclip, X } from 'lucide-react';
import { LanguageFileIcon } from '../../../shared/ui';
import { type ChatAttachment, type ContextMention } from '../hooks/chatTypes';

export interface ComposerChipsBarProps {
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly mentions: ReadonlyArray<ContextMention>;
  readonly onRemoveAttachment: (id: string) => void;
  readonly onRemoveMention: (id: string) => void;
  readonly onOpenFileReference: (reference: string) => void;
}

export function ComposerChipsBar({
  attachments,
  mentions,
  onRemoveAttachment,
  onRemoveMention,
  onOpenFileReference
}: ComposerChipsBarProps) {
  if (attachments.length === 0 && mentions.length === 0) {
    return null;
  }

  return (
    <div className="mb-2 flex flex-wrap gap-1.5" data-testid="composer-chips-bar">
      {attachments.map((att) => (
        <span
          key={att.id}
          data-testid={`composer-attachment-${att.name}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#22252d] p-1 pr-2 text-[11px] text-zinc-300"
        >
          {att.kind === 'image' && att.previewUrl ? (
            <img src={att.previewUrl} alt={att.name} className="h-6 w-6 rounded object-cover" />
          ) : (
            <Paperclip size={11} strokeWidth={1.6} className="ml-1 text-zinc-500" />
          )}
          <span className="max-w-[130px] truncate">{att.name}</span>
          <button
            type="button"
            aria-label={`Remover anexo ${att.name}`}
            onClick={() => onRemoveAttachment(att.id)}
            className="cursor-pointer rounded-full p-0.5 text-zinc-500 hover:text-rose-400"
          >
            <X size={11} />
          </button>
        </span>
      ))}

      {mentions.map((mention) => (
        <span
          key={mention.id}
          data-testid={`composer-mention-${mention.label}`}
          className="inline-flex items-center gap-1 rounded-md border border-sky-400/25 bg-sky-500/12 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-300"
        >
          <LanguageFileIcon
            name={mention.label}
            isFolder={mention.kind === 'folder'}
            size={11}
          />
          <button
            type="button"
            onClick={() => onOpenFileReference(mention.label)}
            className="cursor-pointer hover:underline"
          >
            @{mention.label}
          </button>
          <button
            type="button"
            aria-label={`Remover menção ${mention.label}`}
            onClick={() => onRemoveMention(mention.id)}
            className="cursor-pointer text-sky-400 hover:text-rose-400"
          >
            <X size={11} />
          </button>
        </span>
      ))}
    </div>
  );
}
