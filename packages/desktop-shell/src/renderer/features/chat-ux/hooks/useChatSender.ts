import { useCallback } from 'react';
import {
  type BentoChatControllerOptions,
  buildChatHistory,
  type ChatAttachment,
  type ChatTurn,
  type ChatTurnStatus,
  type ContextMention
} from './chatTypes';
import { getChatSession, updateChatSession } from './chatSessionStore';
import { getChatEffortOverride } from './chatEffortStore';
import { buildActivityRequestId } from './chatActivity';

type SenderOptions = Pick<BentoChatControllerOptions, 'activeAccountId' | 'activeModel' | 'onTurnCompleted'>;
type SendTarget = { readonly id: string; readonly prompt: string; readonly mentions: ReadonlyArray<ContextMention>; readonly workspaceDirectory: string };

// `key` é fixado no envio: a resposta volta para a aba que perguntou, mesmo se você já trocou de aba.
function updateTurnResult(key: string, turnId: string, responseText: string, status: ChatTurnStatus): void {
  updateChatSession(key, (s) => ({
    ...s,
    turns: s.turns.map((item) => (item.id === turnId ? { ...item, response: responseText, status } : item))
  }));
}

function addPendingTurn(key: string, turn: Omit<ChatTurn, 'index' | 'response' | 'status' | 'createdAt'>): void {
  updateChatSession(key, (s) => ({
    ...s,
    turns: [
      ...s.turns,
      { ...turn, index: s.turns.length + 1, response: 'Pensando...', status: 'pending', createdAt: new Date().toISOString() }
    ],
    activeTurnId: turn.id
  }));
}

/** Envia o turno ao Claude e grava a resposta (ou o erro) no turno; devolve se terminou bem. */
async function sendTurn(key: string, target: SendTarget, options: SenderOptions): Promise<boolean> {
  const { id, prompt, mentions, workspaceDirectory } = target;
  const history = buildChatHistory(getChatSession(key).turns.filter((turn) => turn.id !== id));
  const effortOverride = getChatEffortOverride();
  try {
    const result = await window.bentoApi.chat.sendMessage({
      requestId: buildActivityRequestId(key, id),
      accountId: options.activeAccountId,
      model: options.activeModel,
      ...(effortOverride ? { effort: effortOverride } : {}),
      workspaceDirectory: workspaceDirectory,
      prompt,
      mentions: mentions.map((item) => item.label),
      history
    });
    updateTurnResult(key, id, result.ok ? result.data.reply : result.error.message, result.ok ? 'done' : 'error');
    return result.ok;
  } catch (error: unknown) {
    updateTurnResult(key, id, error instanceof Error ? error.message : 'Falha ao enviar mensagem ao Claude.', 'error');
    return false;
  }
}

/** Acrescenta um turno à conversa da aba e o envia ao Claude. */
export function useChatSender(sessionKey: string, workspaceDirectory: string | null, options: SenderOptions) {
  const { activeAccountId, activeModel, onTurnCompleted } = options;
  return useCallback(
    async (prompt: string, attachments: ReadonlyArray<ChatAttachment>, mentions: ReadonlyArray<ContextMention>) => {
      const id = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      addPendingTurn(sessionKey, { id, prompt, attachments, mentions });
      if (!workspaceDirectory) {
        updateTurnResult(sessionKey, id, 'Nenhuma aba de projeto ativa para executar o Claude.', 'error');
        return;
      }
      updateChatSession(sessionKey, (s) => ({ ...s, isSending: true }));
      try {
        if (await sendTurn(sessionKey, { id, prompt, mentions, workspaceDirectory }, { activeAccountId, activeModel })) {
          onTurnCompleted?.();
        }
      } finally {
        updateChatSession(sessionKey, (s) => ({ ...s, isSending: false }));
      }
    },
    [sessionKey, activeAccountId, activeModel, workspaceDirectory, onTurnCompleted]
  );
}
