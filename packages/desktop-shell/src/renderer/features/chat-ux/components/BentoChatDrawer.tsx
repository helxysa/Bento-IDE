import { type MouseEvent as ReactMouseEvent, useEffect, useRef } from 'react';
import { MessageSquare } from 'lucide-react';
import { type ClaudeModelId, type ClaudeModelOption } from '@bento/core-domain';
import { IconCloseButton, LanguageFileIcon } from '../../../shared/ui';
import { type BentoChatControllerState } from '../hooks/useBentoChatController';
import { ChatActivityFeed } from './ChatActivityFeed';
import { ChatMarkdownRenderer } from './ChatMarkdownRenderer';
import { MultimodalContextComposer } from './MultimodalContextComposer';
import { TurnNavigationDotsRail } from './TurnNavigationDotsRail';

const MIN_CHAT_WIDTH_PX = 320;
const MAX_CHAT_WIDTH_PX = 720;

export interface BentoChatDrawerProps {
  readonly controller: BentoChatControllerState;
  readonly suggestedFiles: ReadonlyArray<string>;
  readonly availableModels: ReadonlyArray<ClaudeModelOption>;
  readonly activeModel: ClaudeModelId;
  readonly onSelectModel: (model: ClaudeModelId) => void;
  readonly widthPx: number;
  readonly onResizeWidth: (widthPx: number) => void;
}

export function BentoChatDrawer({
  controller,
  suggestedFiles,
  availableModels,
  activeModel,
  onSelectModel,
  widthPx,
  onResizeWidth
}: BentoChatDrawerProps) {
  const turnRefs = useRef<Map<string, HTMLElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const ignoreObserverUntilRef = useRef<number>(0);
  const { open, turns, setActiveTurnId } = controller;

  useEffect(() => {
    if (!open || turns.length === 0) {
      return undefined;
    }
    const root = scrollContainerRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < ignoreObserverUntilRef.current) {
          return;
        }
        const visible = entries.find((entry) => entry.isIntersecting);
        const turnId = visible?.target.getAttribute('data-turn-id');
        if (turnId) {
          setActiveTurnId(turnId);
        }
      },
      { root, threshold: 0.6 }
    );

    for (const element of turnRefs.current.values()) {
      observer.observe(element);
    }

    return () => observer.disconnect();
  }, [open, turns.length, setActiveTurnId]);

  if (!open) {
    return null;
  }

  const handleSelectTurn = (turnId: string) => {
    ignoreObserverUntilRef.current = Date.now() + 600;
    setActiveTurnId(turnId);
    const element = turnRefs.current.get(turnId);
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleResizeStart = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const handleMouseMove = (moveEvent: MouseEvent) => {
      const maxAllowed = Math.min(MAX_CHAT_WIDTH_PX, Math.round(window.innerWidth * 0.6));
      const clamped = Math.max(
        MIN_CHAT_WIDTH_PX,
        Math.min(maxAllowed, window.innerWidth - moveEvent.clientX)
      );
      onResizeWidth(clamped);
    };
    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  return (
    <aside
      aria-label="Bento Chat"
      data-testid="bento-chat-drawer"
      style={{ width: `${widthPx}px` }}
      className="relative flex h-full shrink-0 flex-col border-l border-white/[0.08] bg-[#181a1f]"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Redimensionar painel do chat"
        onMouseDown={handleResizeStart}
        className="absolute inset-y-0 -left-0.5 z-10 w-1.5 cursor-col-resize transition-colors hover:bg-sky-500/40"
      />
      <header className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#1b1d23] px-3.5">
          <div className="flex items-center gap-2">
            <MessageSquare size={13} strokeWidth={1.6} className="text-zinc-400" />
            <h2 className="text-xs font-medium text-zinc-200">Bento Chat</h2>
            <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-500">
              {controller.turns.length}
            </span>
          </div>
          <IconCloseButton size="sm" label="Fechar chat" onClick={controller.closeChat} />
        </header>

        <div className="relative flex min-h-0 flex-1">
          <TurnNavigationDotsRail
            turns={controller.turns}
            activeTurnId={controller.activeTurnId}
            onSelectTurn={handleSelectTurn}
          />

          <div
            ref={scrollContainerRef}
            className="flex-1 space-y-5 overflow-y-auto bg-[#181a1f] py-4 pl-9 pr-4"
          >
            {controller.turns.length === 0 ? (
              <p className="py-12 text-center text-xs text-zinc-500">
                Envie um prompt, cole um print (Ctrl+V) ou inicie uma discussão em uma linha do
                Diff Review.
              </p>
            ) : (
              controller.turns.map((turn) => {
                const isSelectedTurn = turn.id === controller.activeTurnId;
                return (
                <article
                  key={turn.id}
                  data-turn-id={turn.id}
                  data-testid={`chat-turn-${turn.index}`}
                  ref={(node) => {
                    if (node) {
                      turnRefs.current.set(turn.id, node);
                    } else {
                      turnRefs.current.delete(turn.id);
                    }
                  }}
                  data-selected={isSelectedTurn}
                  className="space-y-3 scroll-mt-4"
                >
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl bg-white/[0.07] px-3 py-1.5">
                      <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-zinc-100">
                        {turn.prompt}
                      </pre>
                      {turn.attachments.length > 0 || turn.mentions.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {turn.mentions.map((mention) => (
                            <button
                              key={mention.id}
                              type="button"
                              onClick={() => controller.openFileReference(mention.label)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-400/25 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-300 transition-colors hover:bg-sky-500/25"
                            >
                              <LanguageFileIcon
                                name={mention.label}
                                isFolder={mention.kind === 'folder'}
                                size={11}
                              />
                              <span>@{mention.label}</span>
                            </button>
                          ))}
                          {turn.attachments.map((att) => (
                            <span
                              key={att.id}
                              className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-300"
                            >
                              {att.name}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {turn.status === 'pending' ? (
                    <ChatActivityFeed activity={turn.activity ?? []} live />
                  ) : turn.status === 'error' ? (
                    <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs leading-relaxed text-rose-300">
                      {turn.response}
                    </div>
                  ) : (
                    <>
                      <ChatActivityFeed activity={turn.activity ?? []} live={false} />
                      <ChatMarkdownRenderer
                        content={turn.response}
                        onFileClick={controller.openFileReference}
                        onCommandClick={controller.runCommand}
                      />
                    </>
                  )}
                </article>
                );
              })
            )}
          </div>
        </div>

      <MultimodalContextComposer
        controller={controller}
        suggestedFiles={suggestedFiles}
        availableModels={availableModels}
        activeModel={activeModel}
        onSelectModel={onSelectModel}
      />
    </aside>
  );
}
