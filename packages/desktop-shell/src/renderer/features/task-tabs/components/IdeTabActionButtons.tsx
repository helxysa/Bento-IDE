import { MessageSquare, Terminal } from 'lucide-react';
import { ToolbarButton } from '../../../shared/ui';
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
  return (
    <>
      <ToolbarButton
        icon={<Terminal size={12} strokeWidth={1.6} />}
        label="Terminal"
        title="Alternar Terminal (Ctrl+J)"
        onClick={onToggleTerminal}
        testId="toggle-terminal-button"
      />
      {/* Botão Chat oculto por enquanto: o chat próprio do Bento está desligado (BENTO_CHAT_ENABLED
          em chat-ux/hooks/chatFlags.ts) e o Claude CLI no terminal é o caminho ativo. Ao religar a
          flag, o botão volta sozinho. */}
      {BENTO_CHAT_ENABLED ? (
        <ToolbarButton
          icon={<MessageSquare size={12} strokeWidth={1.6} />}
          label="Chat"
          onClick={onToggleChat}
          active={chatOpen}
          testId="open-bento-chat-button"
        />
      ) : null}
    </>
  );
}
