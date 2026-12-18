import { useMemo, useSyncExternalStore } from 'react';
import type { BentoChatControllerOptions, BentoChatControllerState, ChatTurn } from './chatTypes';
import { getChatSession, NO_TAB_SESSION_KEY, subscribeChatSessions } from './chatSessionStore';
import { useChatActivityStream } from './useChatActivityStream';
import { useChatDraftActions } from './useChatDraftActions';
import { useChatOpen } from './useChatOpen';
import { useChatSender } from './useChatSender';
import { useSessionEditors } from './useSessionEditors';
import { useUsageModal } from './useUsageModal';
import { useWorkspaceChatContext } from './useWorkspaceChatContext';

export type {
  BentoChatControllerOptions,
  BentoChatControllerState,
  ChatAttachment,
  ChatTurn,
  ChatTurnStatus,
  ContextMention
} from './chatTypes';

const CONTEXT_CHAR_BUDGET = 4000;

function contextUsagePercentOf(turns: ReadonlyArray<ChatTurn>): number {
  const totalChars = turns.reduce(
    (sum, turn) => sum + turn.prompt.length + turn.response.length + turn.attachments.length * 200,
    0
  );
  return Math.min(100, Math.round((totalChars / CONTEXT_CHAR_BUDGET) * 100));
}

export function useBentoChatController(options: BentoChatControllerOptions): BentoChatControllerState {
  const { activeAccountId, workspaceDirectory } = options;
  const sessionKey = options.sessionKey ?? NO_TAB_SESSION_KEY;
  const session = useSyncExternalStore(subscribeChatSessions, () => getChatSession(sessionKey));
  const { turns, isSending, draftText, attachments, mentions } = session;
  useChatActivityStream();
  const context = useWorkspaceChatContext(workspaceDirectory);
  const { open, openChat, closeChat, forceOpen } = useChatOpen(options.onOpenChange);
  const editors = useSessionEditors(sessionKey);
  const usage = useUsageModal(activeAccountId, workspaceDirectory);
  const appendTurn = useChatSender(sessionKey, workspaceDirectory, options);
  const actions = useChatDraftActions({
    sessionKey, isSending, draftText, attachments, mentions, appendTurn,
    requestUsage: usage.requestUsage, setDraftText: editors.setDraftText, openChatForPrompt: forceOpen
  });
  const contextUsagePercent = useMemo(() => contextUsagePercentOf(turns), [turns]);

  return {
    ...usage, ...context, ...editors, ...actions,
    open, isSending, turns, activeTurnId: session.activeTurnId, draftText, attachments, mentions,
    contextUsagePercent, openChat, closeChat
  };
}
