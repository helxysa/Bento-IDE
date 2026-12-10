import {
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  useRef
} from 'react';
import { ArrowRight, AtSign, Minimize2, Paperclip } from 'lucide-react';
import { type ClaudeModelId, type ClaudeModelOption } from '@bento/core-domain';
import { type BentoChatControllerState } from '../hooks/useBentoChatController';
import { ChatModelPickerPopover } from './ChatModelPickerPopover';
import { extractTrailingAtQuery, useMentionAutocomplete } from '../hooks/useMentionAutocomplete';
import { useSlashAutocomplete } from '../hooks/useSlashAutocomplete';
import { MentionPickerList, SlashPickerList } from './ComposerAutocompletePopover';
import { ComposerChipsBar } from './ComposerChipsBar';

export interface MultimodalContextComposerProps {
  readonly controller: BentoChatControllerState;
  readonly suggestedFiles: ReadonlyArray<string>;
  readonly availableModels: ReadonlyArray<ClaudeModelOption>;
  readonly activeModel: ClaudeModelId;
  readonly onSelectModel: (model: ClaudeModelId) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsDataURL(file);
  });
}

export function MultimodalContextComposer({
  controller,
  suggestedFiles,
  availableModels,
  activeModel,
  onSelectModel
}: MultimodalContextComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const slash = useSlashAutocomplete(
    controller.draftText,
    controller.slashItems,
    controller.setDraftText
  );
  const mention = useMentionAutocomplete({
    draftText: controller.draftText,
    candidates: controller.workspaceCandidates,
    fallbackFiles: suggestedFiles,
    setDraftText: controller.setDraftText,
    addMention: controller.addMention
  });

  const attachFiles = async (files: FileList | ReadonlyArray<File>) => {
    for (const file of Array.from(files)) {
      if (file.type.startsWith('image/')) {
        const previewUrl = await readFileAsDataUrl(file);
        controller.addAttachment({
          kind: 'image',
          name: file.name || 'print-clipboard.png',
          previewUrl
        });
      } else {
        controller.addAttachment({ kind: 'file', name: file.name });
      }
    }
  };

  const handleDraftChange = (nextValue: string) => {
    controller.setDraftText(nextValue);
    slash.resetIndex();
    mention.resetIndex();
    const nextAt = extractTrailingAtQuery(nextValue);
    if (nextAt !== null) {
      controller.searchWorkspaceEntries(nextAt);
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const imageFiles: File[] = [];
    for (const item of Array.from(event.clipboardData.items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          imageFiles.push(file);
        }
      }
    }
    if (imageFiles.length > 0) {
      event.preventDefault();
      void attachFiles(imageFiles);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.dataTransfer.files.length > 0) {
      void attachFiles(event.dataTransfer.files);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (slash.handleKeyDown(event) || (!slash.open && mention.handleKeyDown(event))) {
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      mention.closeManual();
      controller.sendCurrentDraft();
    }
  };

  return (
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
      className="border-t border-white/[0.07] bg-[#181a1f] p-3"
    >
      <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-500">
        <span data-testid="context-usage-indicator">
          Contexto: <strong className="text-zinc-300">{controller.contextUsagePercent}%</strong>
        </span>
        <button
          type="button"
          onClick={controller.compactContext}
          data-testid="chat-compact-button"
          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
        >
          <Minimize2 size={10} strokeWidth={1.6} />
          <span>/compact</span>
        </button>
      </div>

      <ComposerChipsBar
        attachments={controller.attachments}
        mentions={controller.mentions}
        onRemoveAttachment={controller.removeAttachment}
        onRemoveMention={controller.removeMention}
        onOpenFileReference={controller.openFileReference}
      />

      {slash.open ? (
        <SlashPickerList
          items={slash.matches}
          activeIndex={slash.activeIndex}
          onHover={slash.setActiveIndex}
          onSelect={slash.applyItem}
        />
      ) : mention.open ? (
        <MentionPickerList
          items={mention.items}
          activeIndex={mention.activeIndex}
          onHover={mention.setActiveIndex}
          onSelect={mention.select}
        />
      ) : null}

      <div className="flex flex-col gap-2 rounded-xl border border-white/[0.09] bg-[#1f2229] p-2.5 focus-within:border-white/[0.2]">
        <textarea
          rows={2}
          value={controller.draftText}
          onChange={(event) => handleDraftChange(event.target.value)}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          placeholder="Digite / para comandos e skills, @ para mencionar arquivos, ou cole um print..."
          data-testid="chat-composer-input"
          className="w-full resize-none bg-transparent px-1 text-xs leading-relaxed text-zinc-100 outline-none placeholder:text-zinc-500"
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-0.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) {
                  void attachFiles(event.target.files);
                }
                event.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Anexar arquivo ou imagem"
              data-testid="chat-attach-file-button"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
            >
              <Paperclip size={13} strokeWidth={1.6} />
            </button>
            <button
              type="button"
              onClick={() => {
                controller.searchWorkspaceEntries('');
                mention.toggleManual();
              }}
              aria-label="Mencionar @arquivo ou @pasta"
              data-testid="chat-mention-button"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
            >
              <AtSign size={13} strokeWidth={1.6} />
            </button>
            <ChatModelPickerPopover
              models={availableModels}
              activeModel={activeModel}
              onSelectModel={onSelectModel}
              onViewUsage={controller.requestUsage}
            />
          </div>

          <button
            type="button"
            disabled={controller.isSending}
            onClick={controller.sendCurrentDraft}
            aria-label="Enviar mensagem"
            data-testid="chat-send-button"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-sky-500 text-zinc-950 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowRight size={14} strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  );
}
