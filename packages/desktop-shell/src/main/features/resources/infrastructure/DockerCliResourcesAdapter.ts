import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { type DockerGateway, type DockerSnapshot, type VolumeInfo } from '@bento/core-domain';
import { parseImages, parseInspect, parseStats, parseSystemDfVolumes } from './dockerParsers';

const execFileAsync = promisify(execFile);
const VOLUMES_CACHE_MS = 60_000;

/**
 * Fase 1 da tela Recursos só lê. Lista fechada de subcomandos (R42/FF-32): nada aqui para,
 * remove, cria ou executa algo num container, volume ou imagem.
 */
export const READ_ONLY_DOCKER_COMMANDS: ReadonlyArray<ReadonlyArray<string>> = [
  ['ps'],
  ['inspect'],
  ['stats', '--no-stream'],
  ['system', 'df'],
  ['volume', 'ls'],
  ['volume', 'inspect'],
  ['image', 'ls']
];

export function isReadOnlyDockerCommand(args: ReadonlyArray<string>): boolean {
  return READ_ONLY_DOCKER_COMMANDS.some((allowed) => allowed.every((part, at) => args[at] === part));
}

/** Containers, volumes e imagens pelo CLI do Docker; sem Docker (não instalado ou parado), "indisponível". */
export class DockerCliResourcesAdapter implements DockerGateway {
  private volumes: { readonly at: number; readonly items: VolumeInfo[] } | null = null;

  public constructor(
    private readonly dockerBinary: string = 'docker',
    private readonly now: () => number = Date.now
  ) {}

  public async snapshot(): Promise<DockerSnapshot> {
    const ids = await this.docker(['ps', '-aq', '--no-trunc']).catch(() => null);
    if (ids === null) {
      return { available: false };
    }
    const list = ids.split('\n').map((id) => id.trim()).filter((id) => /^[0-9a-f]{12,64}$/.test(id));
    const [stats, inspect, volumes, images] = await Promise.all([
      this.docker(['stats', '--no-stream', '--format', '{{json .}}']).catch(() => ''),
      // Container que saiu entre o `ps` e o `inspect` faz o inspect falhar: a próxima leitura o pega.
      list.length > 0 ? this.docker(['inspect', ...list]).catch(() => '[]') : Promise.resolve('[]'),
      this.cachedVolumes(),
      this.docker(['image', 'ls', '--format', '{{json .}}']).catch(() => '')
    ]);
    return {
      available: true,
      containers: parseInspect(inspect, parseStats(stats)),
      volumes,
      images: parseImages(images)
    };
  }

  /** `system df -v` leva uns segundos: tamanho dos volumes é lido no máximo uma vez por minuto. */
  private async cachedVolumes(): Promise<VolumeInfo[]> {
    if (this.volumes && this.now() - this.volumes.at < VOLUMES_CACHE_MS) {
      return this.volumes.items;
    }
    const output = await this.docker(['system', 'df', '-v', '--format', '{{json .}}']).catch(() => null);
    const items = output ? parseSystemDfVolumes(output) : (this.volumes?.items ?? []);
    this.volumes = { at: this.now(), items };
    return items;
  }

  private async docker(args: ReadonlyArray<string>): Promise<string> {
    if (!isReadOnlyDockerCommand(args)) {
      throw new Error(`Comando do Docker fora da lista de leitura: ${args.slice(0, 2).join(' ')}`);
    }
    const { stdout } = await execFileAsync(this.dockerBinary, [...args], { timeout: 15_000, maxBuffer: 16 * 1024 * 1024 });
    return stdout;
  }
}
