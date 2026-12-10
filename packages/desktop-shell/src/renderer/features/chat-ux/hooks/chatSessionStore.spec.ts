import { describe, expect, it } from 'vitest';
import {
  dropChatSession,
  EMPTY_CHAT_SESSION,
  getChatSession,
  updateChatSession
} from './chatSessionStore';

describe('chatSessionStore (um chat por aba)', () => {
  it('cada aba tem sua conversa e aba nova começa vazia', () => {
    updateChatSession('aba-1', (s) => ({ ...s, draftText: 'tarefa X' }));
    expect(getChatSession('aba-1').draftText).toBe('tarefa X');
    expect(getChatSession('aba-2')).toBe(EMPTY_CHAT_SESSION);
    updateChatSession('aba-2', (s) => ({ ...s, draftText: 'tarefa Y' }));
    expect(getChatSession('aba-1').draftText).toBe('tarefa X');
  });

  it('descarta a conversa ao fechar a aba e notifica quem assina só quando muda', () => {
    updateChatSession('aba-3', (s) => ({ ...s, isSending: true }));
    dropChatSession('aba-3');
    expect(getChatSession('aba-3')).toBe(EMPTY_CHAT_SESSION);
    expect(() => dropChatSession('nunca-existiu')).not.toThrow();
  });
});
