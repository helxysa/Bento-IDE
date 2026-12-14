import { ipcMain } from 'electron';
import { z } from 'zod';
import { type GetProjectResourcesUseCase } from '@bento/core-domain';
import { respond } from '../../../shared/ipcRespond';
import { RESOURCES_IPC_CHANNELS } from '../../../../shared/contracts/resources-ipc';

const getSchema = z.object({ tabId: z.string().min(1).max(128) }).strict();

/** Tela "Recursos": só leitura do que o projeto da aba ocupa. */
export class ResourcesIpcController {
  public constructor(private readonly getResources: GetProjectResourcesUseCase) {}

  public register(): void {
    ipcMain.handle(RESOURCES_IPC_CHANNELS.GET, (_event, payload: unknown) =>
      respond(() => this.getResources.execute(getSchema.parse(payload).tabId), 'Erro ao ler os recursos do projeto.')
    );
  }
}
