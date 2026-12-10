import { useSyncExternalStore } from 'react';
import {
  CLAUDE_EFFORT_LEVELS,
  DEFAULT_CLAUDE_EFFORT,
  type ClaudeEffortLevel
} from '@bento/core-domain';

const STORAGE_KEY = 'bento:chat-effort';
const listeners = new Set<() => void>();

function readStored(): ClaudeEffortLevel {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return CLAUDE_EFFORT_LEVELS.find((level) => level === raw) ?? DEFAULT_CLAUDE_EFFORT;
  } catch {
    return DEFAULT_CLAUDE_EFFORT;
  }
}

let current: ClaudeEffortLevel = readStored();

export function getChatEffort(): ClaudeEffortLevel {
  return current;
}

/** Só manda `--effort` quando difere do padrão: o Claude Code decide o resto. */
export function getChatEffortOverride(): ClaudeEffortLevel | undefined {
  return current === DEFAULT_CLAUDE_EFFORT ? undefined : current;
}

export function setChatEffort(next: ClaudeEffortLevel): void {
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // sem storage: vale só para esta sessão
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useChatEffort(): ClaudeEffortLevel {
  return useSyncExternalStore(subscribe, getChatEffort, getChatEffort);
}
