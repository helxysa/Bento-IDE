import { type ReclaimAction } from '../domain/ReclaimItem';
import { type DockerControlGateway, type WorktreeRemovalGateway } from '../domain/ResourcePorts';
import { type ProjectResourcesReader } from './GetProjectResourcesUseCase';

/**
 * "O que dá para liberar": executa um item da lista pelo id. O alvo é conferido no main: lê tudo de
 * novo, sem cache, e só executa se o mesmo item (com a mesma ação) ainda for proposto agora. Assim o
 * container só sai parado, a imagem só sem container e a worktree só sem aba e sem mudança.
 */
export class ReclaimSpaceUseCase {
  public constructor(
    private readonly resources: ProjectResourcesReader,
    private readonly docker: DockerControlGateway,
    private readonly worktrees: WorktreeRemovalGateway
  ) {}

  public async execute(tabId: string, itemId: string): Promise<void> {
    const { reclaim } = await this.resources.execute(tabId, { measureDisk: false, fresh: true });
    const item = reclaim.find((candidate) => candidate.id === itemId);
    if (!item?.action) {
      throw new Error('Esse item mudou ou já saiu. Veja a lista de novo.');
    }
    await this.run(item.action);
  }

  private async run(action: ReclaimAction): Promise<void> {
    if (action.kind === 'worktree') {
      await this.worktrees.remove(action.directory, { force: false });
      return;
    }
    for (const container of action.containers) {
      await this.docker.removeStoppedContainer(container);
    }
    for (const volume of action.volumes) {
      await this.docker.removeVolume(volume);
    }
    for (const image of action.images) {
      await this.docker.removeUnusedImage(image);
    }
    if (action.buildCache) {
      await this.docker.pruneBuildCache();
    }
  }
}
