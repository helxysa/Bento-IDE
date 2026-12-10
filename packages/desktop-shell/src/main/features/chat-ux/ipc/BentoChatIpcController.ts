import { ipcMain, type WebContents } from 'electron';
import { z } from 'zod';
import {
  CHAT_IPC_CHANNELS,
  type ChatActivity,
  type SendChatMessageResult,
  type SlashAutocompleteItem,
  type WorkspaceMentionCandidate
} from '../../../../shared/contracts/chat-ipc';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { type ClaudeAccountRuntimeService } from '../../claude-accounts';
import { type BentoDiagnosticsLogger } from '../../diagnostics';
import {
  scanSlashCommandsAndSkills,
  scanWorkspaceEntries
} from '../WorkspaceContextScanner';

const sendMessageSchema = z.object({
  requestId: z.string().min(1).optional(),
  accountId: z.string().min(1).nullable(),
  model: z.string().min(1),
  effort: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).optional(),
  workspaceDirectory: z.string().min(1),
  prompt: z.string().min(1),
  mentions: z.array(z.string()),
  history: z.array(
    z.object({
      role: z.enum(['user', 'assistant']),
      content: z.string()
    })
  )
});

const listEntriesSchema = z.object({
  workspaceDirectory: z.string().min(1),
  query: z.string()
});

const listSlashSchema = z.object({
  workspaceDirectory: z.string().min(1)
});

async function resolveSkillMentions(
  workspaceDirectory: string,
  prompt: string,
  mentions: ReadonlyArray<string>
): Promise<ReadonlyArray<string>> {
  const trimmed = prompt.trim();
  if (!trimmed.startsWith('/')) {
    return mentions;
  }
  const firstToken = trimmed.split(/\s+/)[0] ?? '';
  const items = await scanSlashCommandsAndSkills(workspaceDirectory);
  const matchedSkill = items.find(
    (item) => item.kind === 'skill' && item.trigger === firstToken && item.skillPath
  );
  if (matchedSkill?.skillPath && !mentions.includes(matchedSkill.skillPath)) {
    return [matchedSkill.skillPath, ...mentions];
  }
  return mentions;
}

export class BentoChatIpcController {
  public constructor(
    private readonly claudeRuntime: ClaudeAccountRuntimeService,
    private readonly logger?: Pick<BentoDiagnosticsLogger, 'error'>
  ) {}

  private activityEmitter(sender: WebContents, requestId: string): (activity: ChatActivity) => void {
    return (activity) => {
      if (!sender.isDestroyed()) {
        sender.send(CHAT_IPC_CHANNELS.ACTIVITY, { requestId, activity });
      }
    };
  }

  public register(): void {
    this.registerSendMessage();
    this.registerListHandlers();
  }

  private registerSendMessage(): void {
    ipcMain.handle(CHAT_IPC_CHANNELS.SEND_MESSAGE, async (event, payload: unknown) => {
      try {
        const parsed = sendMessageSchema.parse(payload);
        const enrichedMentions = await resolveSkillMentions(
          parsed.workspaceDirectory,
          parsed.prompt,
          parsed.mentions
        );
        return await this.claudeRuntime.executePrompt({
          accountId: parsed.accountId,
          model: parsed.model,
          ...(parsed.effort ? { effort: parsed.effort } : {}),
          workingDirectory: parsed.workspaceDirectory,
          prompt: parsed.prompt,
          mentions: enrichedMentions,
          history: parsed.history,
          ...(parsed.requestId ? { onActivity: this.activityEmitter(event.sender, parsed.requestId) } : {})
        });
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Erro inesperado ao conversar com o Claude.';
        this.logger?.error({
          scope: 'chat-ipc',
          event: 'chat.send_message.error',
          message,
          error
        });
        return {
          ok: false,
          error: { code: 'CHAT_EXECUTION_ERROR', message }
        } satisfies IpcResponse<SendChatMessageResult>;
      }
    });

  }

  private registerListHandlers(): void {
    ipcMain.handle(CHAT_IPC_CHANNELS.LIST_WORKSPACE_ENTRIES, async (_event, payload: unknown) => {
      try {
        const parsed = listEntriesSchema.parse(payload);
        const entries = await scanWorkspaceEntries(parsed.workspaceDirectory, parsed.query);
        return { ok: true, data: entries } satisfies IpcResponse<
          ReadonlyArray<WorkspaceMentionCandidate>
        >;
      } catch {
        return { ok: true, data: [] } satisfies IpcResponse<
          ReadonlyArray<WorkspaceMentionCandidate>
        >;
      }
    });

    ipcMain.handle(CHAT_IPC_CHANNELS.LIST_SLASH_ITEMS, async (_event, payload: unknown) => {
      try {
        const parsed = listSlashSchema.parse(payload);
        const items = await scanSlashCommandsAndSkills(parsed.workspaceDirectory);
        return { ok: true, data: items } satisfies IpcResponse<
          ReadonlyArray<SlashAutocompleteItem>
        >;
      } catch {
        return { ok: true, data: [] } satisfies IpcResponse<
          ReadonlyArray<SlashAutocompleteItem>
        >;
      }
    });
  }
}
