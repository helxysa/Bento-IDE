import { MessageSquare, Terminal } from 'lucide-react';
import { BENTO_CHAT_ENABLED } from '../../chat-ux';

export interface IdeTabActionButtonsProps {
  readonly chatOpen: boolean;
  readonly onToggleTerminal: () => void;
  readonly onToggleChat: () => void;
}

export function IdeTabActionButtons({
  chatOpen,
  onToggleTerminal,
  onToggleChat
}: IdeTabActionButtonsProps) {
  const chatTone = chatOpen
    ? 'border-sky-400/35 bg-sky-500/15 text-sky-300'
    : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-zinc-100';

  return (
    <>
      <button
        type="button"
        onClick={onToggleTerminal}
        title="Alternar Terminal (Ctrl+J)"
        aria-label="Alternar Terminal"
        data-testid="toggle-terminal-button"
        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors hover:bg-white/[0.09] hover:text-zinc-100"
      >
        <Terminal size={12} strokeWidth={1.6} />
      </button>
      {/* Botão Chat oculto por enquanto: o chat próprio do Bento está desligado (BENTO_CHAT_ENABLED
          em chat-ux/hooks/chatFlags.ts) e o Claude CLI no terminal é o caminho ativo. Ao religar a
          flag, o botão volta sozinho. */}
      {BENTO_CHAT_ENABLED ? (
        <button
          type="button"
          onClick={onToggleChat}
          data-testid="open-bento-chat-button"
          className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${chatTone}`}
        >
          <MessageSquare size={11} strokeWidth={1.6} />
          <span>Chat</span>
        </button>
      ) : null}
    </>
  );
}
