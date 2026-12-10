import { BENTO_CHAT_ENABLED } from './chatFlags';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import {
  type BentoChatControllerOptions,
  type BentoChatControllerState,
  buildChatHistory,
  CLOSED_USAGE_MODAL,
  type ChatAttachment,
  type ChatTurn,
  type ChatTurnStatus,
  type ContextMention,
  createSystemTurn,
  type UsageModalState
} from './chatTypes';
import {
  getChatSession,
  NO_TAB_SESSION_KEY,
  subscribeChatSessions,
  updateChatSession
} from './chatSessionStore';
import { getChatEffortOverride } from './chatEffortStore';
import { buildActivityRequestId } from './chatActivity';
import { useChatActivityStream } from './useChatActivityStream';
import { useSessionEditors } from './useSessionEditors';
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

export function useBentoChatController(
  options: BentoChatControllerOptions
): BentoChatControllerState {
  const { activeAccountId, activeModel, workspaceDirectory, onOpenChange, onTurnCompleted } =
    options;
  const sessionKey = options.sessionKey ?? NO_TAB_SESSION_KEY;
  const [open, setOpen] = useState(false);
  const [usageModal, setUsageModal] = useState<UsageModalState>(CLOSED_USAGE_MODAL);
  const session = useSyncExternalStore(subscribeChatSessions, () => getChatSession(sessionKey));
  const { turns, activeTurnId, draftText, attachments, mentions, isSending } = session;
  useChatActivityStream();
  const { workspaceCandidates, slashItems, searchWorkspaceEntries, openFileReference, runCommand } =
    useWorkspaceChatContext(workspaceDirectory);

  const openChat = useCallback(() => {
    if (!BENTO_CHAT_ENABLED) {
      return;
    }
    setOpen(true);
    onOpenChange?.(true);
  }, [onOpenChange]);

  const closeChat = useCallback(() => {
    setOpen(false);
    onOpenChange?.(false);
  }, [onOpenChange]);

  const { setDraftText, setActiveTurnId, addAttachment, removeAttachment, addMention, removeMention } =
    useSessionEditors(sessionKey);

  // `key` é fixado no envio: a resposta volta para a aba que perguntou, mesmo se você já trocou de aba.
  const updateTurnResult = useCallback(
    (key: string, turnId: string, responseText: string, status: ChatTurnStatus) =>
      updateChatSession(key, (s) => ({
        ...s,
        turns: s.turns.map((item) =>
          item.id === turnId ? { ...item, response: responseText, status } : item
        )
      })),
    []
  );

  const appendTurn = useCallback(
    async (
      promptText: string,
      turnAttachments: ReadonlyArray<ChatAttachment>,
      turnMentions: ReadonlyArray<ContextMention>
    ) => {
      const key = sessionKey;
      const id = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const history = buildChatHistory(getChatSession(key).turns);

      updateChatSession(key, (s) => {
        const turn: ChatTurn = {
          id,
          index: s.turns.length + 1,
          prompt: promptText,
          response: 'Pensando...',
          status: 'pending',
          attachments: turnAttachments,
          mentions: turnMentions,
          createdAt: new Date().toISOString()
        };
        return { ...s, turns: [...s.turns, turn], activeTurnId: id };
      });

      if (!workspaceDirectory) {
        updateTurnResult(key, id, 'Nenhuma aba de projeto ativa para executar o Claude.', 'error');
        return;
      }

      updateChatSession(key, (s) => ({ ...s, isSending: true }));
      const effortOverride = getChatEffortOverride();
      try {
        const result = await window.bentoApi.chat.sendMessage({
          requestId: buildActivityRequestId(key, id),
          accountId: activeAccountId,
          model: activeModel,
          ...(effortOverride ? { effort: effortOverride } : {}),
          workspaceDirectory,
          prompt: promptText,
          mentions: turnMentions.map((item) => item.label),
          history
        });
        if (!result.ok) {
          updateTurnResult(key, id, result.error.message, 'error');
          return;
        }
        updateTurnResult(key, id, result.data.reply, 'done');
        onTurnCompleted?.();
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Falha ao enviar mensagem ao Claude.';
        updateTurnResult(key, id, msg, 'error');
      } finally {
        updateChatSession(key, (s) => ({ ...s, isSending: false }));
      }
    },
    [sessionKey, activeAccountId, activeModel, workspaceDirectory, onTurnCompleted, updateTurnResult]
  );

  const compactContext = useCallback(() => {
    updateChatSession(sessionKey, (s) => {
      if (s.turns.length <= 1) {
        return s;
      }
      const id = `turn-compact-${Date.now()}`;
      const msg = `Contexto compactado com sucesso (${s.turns.length} turnos anteriores resumidos).`;
      return {
        ...s,
        turns: [createSystemTurn({ id, index: 1, prompt: '/compact', response: msg, status: 'done' })],
        activeTurnId: id
      };
    });
  }, [sessionKey]);

  const closeUsageModal = useCallback(() => setUsageModal(CLOSED_USAGE_MODAL), []);

  const requestUsage = useCallback(() => {
    setUsageModal({ open: true, loading: true, text: '', error: null });
    void window.bentoApi.claudeAccounts
      .getUsage(activeAccountId, workspaceDirectory ?? '.')
      .then((response) => {
        setUsageModal(
          response.ok
            ? { open: true, loading: false, text: response.data, error: null }
            : { open: true, loading: false, text: '', error: response.error.message }
        );
      })
      .catch((error: unknown) => {
        const msg = error instanceof Error ? error.message : 'Falha ao consultar /usage.';
        setUsageModal({ open: true, loading: false, text: '', error: msg });
      });
  }, [activeAccountId, workspaceDirectory]);

  const sendCurrentDraft = useCallback(() => {
    if (isSending) {
      return;
    }
    const trimmed = draftText.trim();
    if (trimmed === '/clear') {
      updateChatSession(sessionKey, (s) => ({ ...s, draftText: '', turns: [], activeTurnId: null }));
      return;
    }
    if (trimmed === '/compact') {
      setDraftText('');
      compactContext();
      return;
    }
    if (trimmed === '/usage') {
      setDraftText('');
      requestUsage();
      return;
    }
    if (trimmed.length === 0 && attachments.length === 0 && mentions.length === 0) {
      return;
    }
    void appendTurn(trimmed || '(anexos enviados)', attachments, mentions);
    updateChatSession(sessionKey, (s) => ({ ...s, draftText: '', attachments: [], mentions: [] }));
  }, [
    sessionKey,
    isSending,
    draftText,
    attachments,
    mentions,
    appendTurn,
    compactContext,
    requestUsage,
    setDraftText
  ]);

  const dispatchPrompt = useCallback(
    (prompt: string) => {
      const trimmed = prompt.trim();
      if (trimmed.length === 0) {
        return;
      }
      setOpen(true);
      onOpenChange?.(true);
      void appendTurn(trimmed, [], []);
    },
    [appendTurn, onOpenChange]
  );

  const contextUsagePercent = useMemo(() => {
    const totalChars = turns.reduce(
      (sum, turn) => sum + turn.prompt.length + turn.response.length + turn.attachments.length * 200,
      0
    );
    return Math.min(100, Math.round((totalChars / CONTEXT_CHAR_BUDGET) * 100));
  }, [turns]);

  return {
    usageModal,
    closeUsageModal,
    open,
    isSending,
    turns,
    activeTurnId,
    draftText,
    attachments,
    mentions,
    workspaceCandidates,
    slashItems,
    contextUsagePercent,
    openChat,
    closeChat,
    setActiveTurnId,
    setDraftText,
    addAttachment,
    removeAttachment,
    addMention,
    removeMention,
    searchWorkspaceEntries,
    openFileReference,
    runCommand,
    sendCurrentDraft,
    dispatchPrompt,
    requestUsage,
    compactContext
  };
}
