import { type ChatAttachment, type ChatTurn, type ContextMention } from './chatTypes';

/** Conversa de UMA aba: cada aba tem seu chat, e voltar à aba retoma exatamente de onde parou. */
export interface TabChatSession {
  readonly turns: ReadonlyArray<ChatTurn>;
  readonly activeTurnId: string | null;
  readonly draftText: string;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly mentions: ReadonlyArray<ContextMention>;
  readonly isSending: boolean;
}

export const EMPTY_CHAT_SESSION: TabChatSession = {
  turns: [],
  activeTurnId: null,
  draftText: '',
  attachments: [],
  mentions: [],
  isSending: false
};

export const NO_TAB_SESSION_KEY = '__sem-aba__';

// Fora do React de propósito: sobrevive a trocar de aba, a voltar para a Overview e a respostas
// que chegam depois que o usuário já mudou de aba (elas caem na aba de origem).
const sessions = new Map<string, TabChatSession>();
const listeners = new Set<() => void>();

export function getChatSession(key: string): TabChatSession {
  return sessions.get(key) ?? EMPTY_CHAT_SESSION;
}

export function updateChatSession(
  key: string,
  change: (current: TabChatSession) => TabChatSession
): void {
  sessions.set(key, change(getChatSession(key)));
  listeners.forEach((listener) => listener());
}

export function dropChatSession(key: string): void {
  if (sessions.delete(key)) {
    listeners.forEach((listener) => listener());
  }
}

export function subscribeChatSessions(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
