import { type ClaudeModelId } from '@bento/core-domain';
import {
  type ChatActivity,
  type ChatHistoryItem,
  type SlashAutocompleteItem,
  type WorkspaceMentionCandidate
} from '../../../../shared/contracts/chat-ipc';

export interface ChatAttachment {
  readonly id: string;
  readonly kind: 'image' | 'file';
  readonly name: string;
  readonly previewUrl?: string;
}

export interface ContextMention {
  readonly id: string;
  readonly kind: 'file' | 'folder';
  readonly label: string;
}

export type ChatTurnStatus = 'pending' | 'done' | 'error';

export interface ChatTurn {
  readonly id: string;
  readonly index: number;
  readonly prompt: string;
  readonly response: string;
  readonly status: ChatTurnStatus;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly mentions: ReadonlyArray<ContextMention>;
  readonly createdAt: string;
  /** O que o Claude fez/está fazendo neste turno (vem do stream, sem gastar token). */
  readonly activity?: ReadonlyArray<ChatActivity>;
}

export interface UsageModalState {
  readonly open: boolean;
  readonly loading: boolean;
  readonly text: string;
  readonly error: string | null;
}

export const CLOSED_USAGE_MODAL: UsageModalState = {
  open: false,
  loading: false,
  text: '',
  error: null
};

export interface BentoChatControllerState {
  readonly usageModal: UsageModalState;
  readonly closeUsageModal: () => void;
  readonly open: boolean;
  readonly isSending: boolean;
  readonly turns: ReadonlyArray<ChatTurn>;
  readonly activeTurnId: string | null;
  readonly draftText: string;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly mentions: ReadonlyArray<ContextMention>;
  readonly workspaceCandidates: ReadonlyArray<WorkspaceMentionCandidate>;
  readonly slashItems: ReadonlyArray<SlashAutocompleteItem>;
  readonly contextUsagePercent: number;
  readonly openChat: () => void;
  readonly closeChat: () => void;
  readonly setActiveTurnId: (turnId: string) => void;
  readonly setDraftText: (value: string) => void;
  readonly addAttachment: (attachment: Omit<ChatAttachment, 'id'>) => void;
  readonly removeAttachment: (id: string) => void;
  readonly addMention: (kind: 'file' | 'folder', label: string) => void;
  readonly removeMention: (id: string) => void;
  readonly searchWorkspaceEntries: (query: string) => void;
  readonly openFileReference: (reference: string) => void;
  readonly runCommand: (command: string, execute?: boolean) => void;
  readonly sendCurrentDraft: () => void;
  readonly dispatchPrompt: (prompt: string) => void;
  readonly requestUsage: () => void;
  readonly compactContext: () => void;
}

export interface BentoChatControllerOptions {
  readonly activeAccountId: string | null;
  readonly activeModel: ClaudeModelId;
  readonly workspaceDirectory: string | null;
  /** Id da aba ativa: cada aba tem sua própria conversa. */
  readonly sessionKey?: string | null;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onTurnCompleted?: () => void;
}

export function createSystemTurn(
  turn: Pick<ChatTurn, 'id' | 'index' | 'prompt' | 'response' | 'status'>
): ChatTurn {
  return {
    ...turn,
    attachments: [],
    mentions: [],
    createdAt: new Date().toISOString()
  };
}

export function buildChatHistory(
  turns: ReadonlyArray<ChatTurn>
): ReadonlyArray<ChatHistoryItem> {
  const messages: ChatHistoryItem[] = [];
  for (const turn of turns) {
    if (turn.status !== 'done' || turn.prompt === '/compact') {
      continue;
    }
    messages.push({ role: 'user', content: turn.prompt });
    messages.push({ role: 'assistant', content: turn.response });
  }
  return messages;
}
