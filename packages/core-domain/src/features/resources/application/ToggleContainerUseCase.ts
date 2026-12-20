import { projectContainer } from '../domain/ContainerLinking';
import { type DockerControlGateway } from '../domain/ResourcePorts';
import { type ProjectResourcesReader } from './GetProjectResourcesUseCase';

/**
 * Liga ou desliga um container do projeto da aba: `docker start`/`docker stop` do mesmo container,
 * sem remover; volumes e dados continuam. Container de fora do projeto nunca é tocado.
 */
export class ToggleContainerUseCase {
  public constructor(
    private readonly resources: ProjectResourcesReader,
    private readonly docker: DockerControlGateway
  ) {}

  public async execute(tabId: string, name: string, running: boolean): Promise<void> {
    const { docker } = await this.resources.execute(tabId, { measureDisk: false });
    const container = projectContainer(docker, name);
    if (!container) {
      throw new Error(`O container "${name}" não é deste projeto.`);
    }
    if ((container.state === 'running') === running) {
      return;
    }
    await (running ? this.docker.start(name) : this.docker.stop(name));
  }
}
