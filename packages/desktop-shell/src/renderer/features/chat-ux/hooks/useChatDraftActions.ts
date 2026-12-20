import { useCallback } from 'react';
import { type ChatAttachment, type ContextMention, createSystemTurn } from './chatTypes';
import { updateChatSession } from './chatSessionStore';

type Sender = (prompt: string, attachments: ReadonlyArray<ChatAttachment>, mentions: ReadonlyArray<ContextMention>) => Promise<void>;

interface DraftActionsInput {
  readonly sessionKey: string;
  readonly isSending: boolean;
  readonly draftText: string;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly mentions: ReadonlyArray<ContextMention>;
  readonly appendTurn: Sender;
  readonly requestUsage: () => void;
  readonly setDraftText: (text: string) => void;
  readonly openChatForPrompt: () => void;
}

/** O que o botão Enviar faz: comandos `/clear`, `/compact`, `/usage` ou um turno novo. */
export function useChatDraftActions(input: DraftActionsInput) {
  const { sessionKey, isSending, draftText, attachments, mentions } = input;
  const { appendTurn, requestUsage, setDraftText, openChatForPrompt } = input;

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

  const sendCurrentDraft = useCallback(() => {
    if (isSending) {
      return;
    }
    const trimmed = draftText.trim();
    if (trimmed === '/clear') {
      updateChatSession(sessionKey, (s) => ({ ...s, draftText: '', turns: [], activeTurnId: null }));
      return;
    }
    if (trimmed === '/compact' || trimmed === '/usage') {
      setDraftText('');
      (trimmed === '/compact' ? compactContext : requestUsage)();
      return;
    }
    if (trimmed.length === 0 && attachments.length === 0 && mentions.length === 0) {
      return;
    }
    void appendTurn(trimmed || '(anexos enviados)', attachments, mentions);
    updateChatSession(sessionKey, (s) => ({ ...s, draftText: '', attachments: [], mentions: [] }));
  }, [sessionKey, isSending, draftText, attachments, mentions, appendTurn, compactContext, requestUsage, setDraftText]);

  const dispatchPrompt = useCallback(
    (prompt: string) => {
      const trimmed = prompt.trim();
      if (trimmed.length === 0) {
        return;
      }
      openChatForPrompt();
      void appendTurn(trimmed, [], []);
    },
    [appendTurn, openChatForPrompt]
  );

  return { compactContext, sendCurrentDraft, dispatchPrompt };
}
