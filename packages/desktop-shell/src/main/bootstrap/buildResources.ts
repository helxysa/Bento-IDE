import fs from 'node:fs/promises';
import {
  GetProjectResourcesUseCase,
  RemoveVolumeUseCase,
  RemoveWorktreeUseCase,
  ToggleContainerUseCase,
  WatchDockerChangesUseCase,
  type TaskTabRepository
} from '@bento/core-domain';
import {
  DockerCliResourcesAdapter,
  DuDiskUsageAdapter,
  GitWorktreeInventoryAdapter,
  GitWorktreeRemovalAdapter,
  ProcTabMemoryAdapter,
  ResourcesIpcController
} from '../features/resources';

export interface ResourcesWiringDeps {
  readonly taskTabRepo: TaskTabRepository;
  readonly tmuxSocketPath: string;
  readonly browserProfileRoot: string;
}

/** Tela "Recursos" (leitura e ações) e ferramenta `list_environment_resources` (só a leitura). */
export function buildResources(deps: ResourcesWiringDeps): { readonly useCase: GetProjectResourcesUseCase; readonly ipc: ResourcesIpcController } {
  const docker = new DockerCliResourcesAdapter();
  const useCase = new GetProjectResourcesUseCase({
    tabs: deps.taskTabRepo,
    inventory: new GitWorktreeInventoryAdapter(),
    disk: new DuDiskUsageAdapter(),
    memory: new ProcTabMemoryAdapter(deps.tmuxSocketPath, deps.browserProfileRoot),
    docker,
    directoryExists: async (directory) => (await fs.stat(directory).catch(() => null))?.isDirectory() ?? false
  });
  const ipc = new ResourcesIpcController({
    get: useCase,
    toggleContainer: new ToggleContainerUseCase(useCase, docker),
    removeVolume: new RemoveVolumeUseCase(useCase, docker),
    removeWorktree: new RemoveWorktreeUseCase(useCase, new GitWorktreeRemovalAdapter()),
    watchChanges: new WatchDockerChangesUseCase(docker)
  });
  return { useCase, ipc };
}
