import { ipcMain } from 'electron';
import { z } from 'zod';
import {
  type ListServersUseCase,
  type ListTabLeftoversUseCase,
  type ReadProjectConsumptionUseCase,
  type RecipeForgetter,
  type ServerStarter,
  type StopTabLeftoversUseCase
} from '@bento/core-domain';
import { respond } from '../../../shared/ipcRespond';
import { TAB_LEFTOVERS_IPC_CHANNELS as CHANNELS } from '../../../../shared/contracts/tab-leftovers-ipc';

const text = z.string().min(1).max(128);
const id = z.string().regex(/^[\w-]{1,64}$/);
const choice = { ticket: text, pids: z.array(z.number().int().positive()).max(200) };

const schemas = {
  list: z.object({ tabId: text }).strict(),
  servers: z.object({ workspaceId: text, projectId: text, open: z.boolean() }).strict(),
  consumption: z.object({ workspaceId: text, projectId: text }).strict(),
  stop: z.object(choice).strict(),
  server: z.object({ id }).strict(),
  restart: z.object({ id, ...choice }).strict()
};

export interface TabLeftoversIpcDeps {
  readonly list: Pick<ListTabLeftoversUseCase, 'execute'>;
  readonly servers: Pick<ListServersUseCase, 'execute'>;
  readonly stop: Pick<StopTabLeftoversUseCase, 'execute'>;
  readonly consumption: Pick<ReadProjectConsumptionUseCase, 'execute'>;
  readonly launch: ServerStarter;
  readonly recipes: RecipeForgetter;
}

/**
 * O que as abas deixaram rodando: o aviso de fechar e o painel de servidores. Para a tela vão só
 * nome, portas e pasta; a linha de comando fica no processo principal (R18).
 */
export class TabLeftoversIpcController {
  public constructor(private readonly deps: TabLeftoversIpcDeps) {}

  public register(): void {
    const { list, servers, consumption, stop, launch, recipes } = this.deps;
    handle(CHANNELS.LIST, 'Erro ao conferir o que a aba deixou rodando.', (payload) => list.execute(schemas.list.parse(payload).tabId));
    handle(CHANNELS.SERVERS, 'Erro ao listar os servidores.', (payload) => servers.execute(schemas.servers.parse(payload)));
    handle(CHANNELS.CONSUMPTION, 'Erro ao ler o consumo.', (payload) => consumption.execute(schemas.consumption.parse(payload)));
    handle(CHANNELS.STOP, 'Erro ao desligar.', (payload) => stop.execute(schemas.stop.parse(payload)));
    handle(CHANNELS.START, 'Erro ao ligar.', (payload) => launch.start(schemas.server.parse(payload).id));
    handle(CHANNELS.RESTART, 'Erro ao reiniciar.', async (payload) => {
      const { id: server, ...chosen } = schemas.restart.parse(payload);
      await launch.restart(server, chosen);
    });
    handle(CHANNELS.FORGET, 'Erro ao tirar da lista.', (payload) => recipes.remove(schemas.server.parse(payload).id));
  }
}

function handle(channel: string, failure: string, task: (payload: unknown) => Promise<unknown>): void {
  ipcMain.handle(channel, (_event, payload: unknown) => respond(async () => task(payload), failure));
}
