import { type DockerControlGateway } from '../domain/ResourcePorts';
import { type ProjectResourcesReader } from './GetProjectResourcesUseCase';

/** Apaga um volume do projeto da aba; volume montado por container ligado é bloqueado (desligar antes). */
export class RemoveVolumeUseCase {
  public constructor(
    private readonly resources: ProjectResourcesReader,
    private readonly docker: DockerControlGateway
  ) {}

  public async execute(tabId: string, name: string): Promise<void> {
    const { docker } = await this.resources.execute(tabId, { measureDisk: false });
    const volume = docker.volumes.find((item) => item.name === name);
    if (!volume) {
      throw new Error(`O volume "${name}" não é deste projeto.`);
    }
    if (volume.inUseByRunning) {
      throw new Error(`O volume "${name}" está em uso por um container ligado. Desligue o container antes.`);
    }
    await this.docker.removeVolume(name);
  }
}
