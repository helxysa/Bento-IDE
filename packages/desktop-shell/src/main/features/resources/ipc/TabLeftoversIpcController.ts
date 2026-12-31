import { ipcMain } from 'electron';
import { z } from 'zod';
import { type ListTabLeftoversUseCase } from '@bento/core-domain';
import { respond } from '../../../shared/ipcRespond';
import { TAB_LEFTOVERS_IPC_CHANNELS } from '../../../../shared/contracts/tab-leftovers-ipc';

const listSchema = z.object({ tabId: z.string().min(1).max(128) }).strict();

/** O que a aba deixou rodando, para o aviso de fechar; só nome, portas e pasta vão para a tela (R18). */
export class TabLeftoversIpcController {
  public constructor(private readonly list: Pick<ListTabLeftoversUseCase, 'execute'>) {}

  public register(): void {
    ipcMain.handle(TAB_LEFTOVERS_IPC_CHANNELS.LIST, (_event, payload: unknown) =>
      respond(() => this.list.execute(listSchema.parse(payload).tabId), 'Erro ao conferir o que a aba deixou rodando.')
    );
  }
}
