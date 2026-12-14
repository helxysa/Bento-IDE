import fs from 'node:fs/promises';
import { GetProjectResourcesUseCase, type TaskTabRepository } from '@bento/core-domain';
import {
  DockerCliResourcesAdapter,
  DuDiskUsageAdapter,
  GitWorktreeInventoryAdapter,
  ProcTabMemoryAdapter,
  ResourcesIpcController
} from '../features/resources';

export interface ResourcesWiringDeps {
  readonly taskTabRepo: TaskTabRepository;
  readonly tmuxSocketPath: string;
  readonly browserProfileRoot: string;
}

/** Tela "Recursos" e ferramenta `list_environment_resources`: o mesmo use case, só leitura. */
export function buildResources(deps: ResourcesWiringDeps): { readonly useCase: GetProjectResourcesUseCase; readonly ipc: ResourcesIpcController } {
  const useCase = new GetProjectResourcesUseCase({
    tabs: deps.taskTabRepo,
    inventory: new GitWorktreeInventoryAdapter(),
    disk: new DuDiskUsageAdapter(),
    memory: new ProcTabMemoryAdapter(deps.tmuxSocketPath, deps.browserProfileRoot),
    docker: new DockerCliResourcesAdapter(),
    directoryExists: async (directory) => (await fs.stat(directory).catch(() => null))?.isDirectory() ?? false
  });
  return { useCase, ipc: new ResourcesIpcController(useCase) };
}
