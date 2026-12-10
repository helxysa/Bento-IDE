import { useCallback } from 'react';
import { updateChatSession } from './chatSessionStore';
import { type ChatAttachment } from './chatTypes';

/** Edições simples (rascunho, anexos, menções) da conversa de uma aba. */
export function useSessionEditors(sessionKey: string) {
  const setDraftText = useCallback(
    (value: string) => updateChatSession(sessionKey, (s) => ({ ...s, draftText: value })),
    [sessionKey]
  );

  const setActiveTurnId = useCallback(
    (turnId: string) => updateChatSession(sessionKey, (s) => ({ ...s, activeTurnId: turnId })),
    [sessionKey]
  );

  const addAttachment = useCallback(
    (attachment: Omit<ChatAttachment, 'id'>) => {
      const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      updateChatSession(sessionKey, (s) => ({
        ...s,
        attachments: [...s.attachments, { ...attachment, id }]
      }));
    },
    [sessionKey]
  );

  const removeAttachment = useCallback(
    (id: string) =>
      updateChatSession(sessionKey, (s) => ({
        ...s,
        attachments: s.attachments.filter((item) => item.id !== id)
      })),
    [sessionKey]
  );

  const addMention = useCallback(
    (kind: 'file' | 'folder', label: string) => {
      const cleaned = label.trim().replace(/^@+/, '');
      if (cleaned.length === 0) {
        return;
      }
      const id = `mnt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      updateChatSession(sessionKey, (s) =>
        s.mentions.some((item) => item.label === cleaned)
          ? s
          : { ...s, mentions: [...s.mentions, { id, kind, label: cleaned }] }
      );
    },
    [sessionKey]
  );

  const removeMention = useCallback(
    (id: string) =>
      updateChatSession(sessionKey, (s) => ({
        ...s,
        mentions: s.mentions.filter((item) => item.id !== id)
      })),
    [sessionKey]
  );

  return { setDraftText, setActiveTurnId, addAttachment, removeAttachment, addMention, removeMention };
}
