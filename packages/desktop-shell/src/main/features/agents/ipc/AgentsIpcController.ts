import { ipcMain } from 'electron';
import { z } from 'zod';
import {
  type ListAgentsOverviewUseCase,
  type LoadAgentBoardUseCase,
  type ReadTabsMemoryUseCase,
  type ReadBoardDigestUseCase,
  type SaveAgentBoardUseCase
} from '@bento/core-domain';
import { respond } from '../../../shared/ipcRespond';
import { AGENTS_IPC_CHANNELS } from '../../../../shared/contracts/agents-ipc';

/** Imagens coladas vão dentro da cena; acima disso o quadro não é gravado. */
const MAX_SCENE_CHARS = 50_000_000;
const workspaceId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const loadSchema = z.object({ workspaceId }).strict();
const digestSchema = z.object({ workspaceId, filter: z.string().max(60).optional() }).strict();
const saveSchema = z.object({ workspaceId, scene: z.string().max(MAX_SCENE_CHARS) }).strict();

export interface AgentBoardUseCases {
  readonly load: LoadAgentBoardUseCase;
  readonly save: SaveAgentBoardUseCase;
  readonly digest: ReadBoardDigestUseCase;
}

export class AgentsIpcController {
  public constructor(
    private readonly listAgents: ListAgentsOverviewUseCase,
    private readonly boards: AgentBoardUseCases,
    private readonly memory: ReadTabsMemoryUseCase
  ) {}

  public register(): void {
    ipcMain.handle(AGENTS_IPC_CHANNELS.LIST, async () => {
      try {
        return { ok: true, data: await this.listAgents.execute() };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Erro ao listar os agentes.';
        return { ok: false, error: { code: 'UNEXPECTED_ERROR', message } };
      }
    });
    ipcMain.handle(AGENTS_IPC_CHANNELS.MEMORY, () => respond(() => this.memory.execute(), 'Erro ao ler a memória das abas.'));
    ipcMain.handle(AGENTS_IPC_CHANNELS.LOAD_BOARD, (_event, payload: unknown) =>
      respond(() => this.boards.load.execute(loadSchema.parse(payload).workspaceId), 'Erro ao abrir o quadro de agentes.')
    );
    ipcMain.handle(AGENTS_IPC_CHANNELS.BOARD_DIGEST, (_event, payload: unknown) =>
      respond(() => {
        const input = digestSchema.parse(payload);
        return this.boards.digest.forWorkspace(input.workspaceId, input.filter);
      }, 'Erro ao ler o quadro.')
    );
    ipcMain.handle(AGENTS_IPC_CHANNELS.SAVE_BOARD, (_event, payload: unknown) =>
      respond(async () => {
        const input = saveSchema.parse(payload);
        await this.boards.save.execute(input.workspaceId, input.scene);
        return null;
      }, 'Erro ao salvar o quadro de agentes.')
    );
  }
}
