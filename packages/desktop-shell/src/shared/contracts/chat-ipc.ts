import { type ClaudeEffortLevel, type ClaudeModelId } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

export const CHAT_IPC_CHANNELS = {
  SEND_MESSAGE: 'bento:chat:send-message',
  LIST_WORKSPACE_ENTRIES: 'bento:chat:list-workspace-entries',
  LIST_SLASH_ITEMS: 'bento:chat:list-slash-items',
  ACTIVITY: 'bento:chat:activity'
} as const;

export interface ChatHistoryItem {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface WorkspaceMentionCandidate {
  readonly kind: 'file' | 'folder';
  readonly relativePath: string;
}

export interface SlashAutocompleteItem {
  readonly id: string;
  readonly trigger: string;
  readonly kind: 'command' | 'skill';
  readonly description: string;
  readonly skillPath?: string;
}

/** Uma ação que o Claude está fazendo (ferramenta, agente...), extraída do stream que ele já emite. */
export interface ChatActivity {
  readonly id: string;
  /** status = etapas do próprio Claude Code (iniciando, hooks, aguardando o modelo, raciocínio). */
  readonly kind: 'tool' | 'agent' | 'status';
  /** Verbo curto em português: Lendo, Editando, Executando... */
  readonly label: string;
  /** Alvo: caminho do arquivo, comando (sem segredos), padrão de busca, descrição do agente. */
  readonly detail: string;
  readonly state: 'running' | 'done' | 'error';
  /** Id do agente que disparou esta ação (ações de subagentes ficam aninhadas). */
  readonly parentId: string | null;
}

export interface ChatActivityEvent {
  readonly requestId: string;
  readonly activity: ChatActivity;
}

export interface SendChatMessageRequest {
  /** Liga os eventos de atividade a este envio. */
  readonly requestId?: string;
  readonly accountId: string | null;
  readonly model: ClaudeModelId;
  /** Omitido = esforço padrão do Claude Code. */
  readonly effort?: ClaudeEffortLevel;
  readonly workspaceDirectory: string;
  readonly prompt: string;
  readonly mentions: ReadonlyArray<string>;
  readonly history: ReadonlyArray<ChatHistoryItem>;
}

export interface SendChatMessageResult {
  readonly reply: string;
  readonly model: ClaudeModelId;
  readonly accountLabel: string;
}

export interface ChatBridgeApi {
  sendMessage(
    request: SendChatMessageRequest
  ): Promise<IpcResponse<SendChatMessageResult>>;
  listWorkspaceEntries(
    workspaceDirectory: string,
    query: string
  ): Promise<IpcResponse<ReadonlyArray<WorkspaceMentionCandidate>>>;
  listSlashItems(
    workspaceDirectory: string
  ): Promise<IpcResponse<ReadonlyArray<SlashAutocompleteItem>>>;
  onActivity(listener: (event: ChatActivityEvent) => void): () => void;
}
