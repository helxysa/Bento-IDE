import { ipcMain, type WebContents } from 'electron';
import { z } from 'zod';
import {
  type GetProjectResourcesUseCase,
  type ReclaimSpaceUseCase,
  type RemoveVolumeUseCase,
  type RemoveWorktreeUseCase,
  type ToggleContainerUseCase,
  type WatchDockerChangesUseCase
} from '@bento/core-domain';
import { respond } from '../../../shared/ipcRespond';
import { RESOURCES_IPC_CHANNELS } from '../../../../shared/contracts/resources-ipc';

const tabId = z.string().min(1).max(128);
const dockerName = z.string().min(1).max(255);
const getSchema = z.object({ tabId }).strict();
const containerSchema = z.object({ tabId, name: dockerName, running: z.boolean() }).strict();
const volumeSchema = z.object({ tabId, name: dockerName }).strict();
const reclaimSchema = z.object({ tabId, itemId: z.string().min(1).max(4200) }).strict();
const worktreeSchema = z.object({ tabId, directory: z.string().min(1).max(4096), force: z.boolean() }).strict();

export interface ResourcesUseCases {
  readonly get: GetProjectResourcesUseCase;
  readonly toggleContainer: ToggleContainerUseCase;
  readonly removeVolume: RemoveVolumeUseCase;
  readonly removeWorktree: RemoveWorktreeUseCase;
  readonly reclaim: ReclaimSpaceUseCase;
  readonly watchChanges: WatchDockerChangesUseCase;
}

/** Tela "Recursos": leitura, ações com o alvo conferido no use case e eventos do Docker com a tela aberta. */
export class ResourcesIpcController {
  /** Janelas que já têm o aviso de "fechou": um por janela, não um por abertura da tela. */
  private readonly trackedSenders = new Set<number>();

  public constructor(private readonly useCases: ResourcesUseCases) {}

  public register(): void {
    const { get, toggleContainer, removeVolume, removeWorktree, reclaim } = this.useCases;
    ipcMain.handle(RESOURCES_IPC_CHANNELS.GET, (_event, payload: unknown) =>
      respond(() => get.execute(getSchema.parse(payload).tabId), 'Erro ao ler os recursos do projeto.')
    );
    ipcMain.handle(RESOURCES_IPC_CHANNELS.LAST_READING, (_event, payload: unknown) =>
      respond(() => get.lastReading(getSchema.parse(payload).tabId), 'Erro ao ler a última leitura dos recursos.')
    );
    ipcMain.handle(RESOURCES_IPC_CHANNELS.RECLAIM, (_event, payload: unknown) =>
      respond(async () => {
        const input = reclaimSchema.parse(payload);
        await reclaim.execute(input.tabId, input.itemId);
        return null;
      }, 'Erro ao liberar espaço.')
    );
    ipcMain.handle(RESOURCES_IPC_CHANNELS.SET_CONTAINER_RUNNING, (_event, payload: unknown) =>
      respond(async () => {
        const input = containerSchema.parse(payload);
        await toggleContainer.execute(input.tabId, input.name, input.running);
        return null;
      }, 'Erro ao ligar ou desligar o container.')
    );
    ipcMain.handle(RESOURCES_IPC_CHANNELS.REMOVE_VOLUME, (_event, payload: unknown) =>
      respond(async () => {
        const input = volumeSchema.parse(payload);
        await removeVolume.execute(input.tabId, input.name);
        return null;
      }, 'Erro ao apagar o volume.')
    );
    ipcMain.handle(RESOURCES_IPC_CHANNELS.REMOVE_WORKTREE, (_event, payload: unknown) =>
      respond(async () => {
        const input = worktreeSchema.parse(payload);
        await removeWorktree.execute(input.tabId, input.directory, input.force);
        return null;
      }, 'Erro ao apagar a worktree.')
    );
    ipcMain.handle(RESOURCES_IPC_CHANNELS.WATCH, (event) => respond(async () => this.watch(event.sender), 'Erro ao observar o Docker.'));
    ipcMain.handle(RESOURCES_IPC_CHANNELS.UNWATCH, (event) =>
      respond(async () => {
        this.useCases.watchChanges.unsubscribe(String(event.sender.id));
        return null;
      }, 'Erro ao parar de observar o Docker.')
    );
  }

  /** Um observador por janela; janela fechada ou recarregada para de observar. */
  private watch(sender: WebContents): null {
    const watcherId = String(sender.id);
    this.useCases.watchChanges.subscribe(watcherId, () => {
      if (!sender.isDestroyed()) {
        sender.send(RESOURCES_IPC_CHANNELS.CHANGED);
      }
    });
    if (!this.trackedSenders.has(sender.id)) {
      this.trackedSenders.add(sender.id);
      sender.once('destroyed', () => {
        this.trackedSenders.delete(sender.id);
        this.useCases.watchChanges.unsubscribe(watcherId);
      });
    }
    return null;
  }
}
