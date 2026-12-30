import { ipcMain } from 'electron';
import { z } from 'zod';
import { type GetClaudeToolsUseCase, type SetClaudeToolUseCase } from '@bento/core-domain';
import { respond } from '../../../shared/ipcRespond';
import { CLAUDE_TOOLS_IPC_CHANNELS } from '../../../../shared/contracts/claude-tools-ipc';

const tabId = z.string().min(1).max(128);
const tabSchema = z.object({ tabId }).strict();
const setSchema = z.object({ tabId, kind: z.enum(['plugin', 'skill', 'mcp']), name: z.string().min(1).max(200), enabled: z.boolean() }).strict();

/** Painel "Extensões": a tela manda só a aba e o nome; o projeto o main acha no registro. */
export class ClaudeToolsIpcController {
  public constructor(private readonly useCases: { readonly get: GetClaudeToolsUseCase; readonly set: SetClaudeToolUseCase }) {}

  public register(): void {
    const { get, set } = this.useCases;
    ipcMain.handle(CLAUDE_TOOLS_IPC_CHANNELS.GET, (_event, payload: unknown) =>
      respond(() => get.execute(tabSchema.parse(payload).tabId), 'Erro ao ler as extensões do Claude.')
    );
    ipcMain.handle(CLAUDE_TOOLS_IPC_CHANNELS.SET, (_event, payload: unknown) =>
      respond(async () => {
        const input = setSchema.parse(payload);
        await set.execute(input.tabId, input.kind, input.name, input.enabled);
        return get.execute(input.tabId);
      }, 'Erro ao guardar a escolha.')
    );
  }
}
