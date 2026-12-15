import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import {
  type DockerControlGateway,
  type DockerEventsGateway,
  type DockerGateway,
  type DockerSnapshot,
  type DockerWatch,
  type VolumeInfo
} from '@bento/core-domain';
import { parseImages, parseInspect, parseStats, parseSystemDfVolumes } from './dockerParsers';

const execFileAsync = promisify(execFile);
const VOLUMES_CACHE_MS = 60_000;

/**
 * Lista fechada de subcomandos do Docker da tela Recursos (R42/FF-32): leitura, `events` com a tela
 * aberta, ligar/desligar o mesmo container e apagar volume. Nada remove container ou imagem, nem roda
 * algo dentro de um container. Sempre `execFile`/`spawn` sem shell.
 */
export const DOCKER_COMMANDS: ReadonlyArray<ReadonlyArray<string>> = [
  ['ps'],
  ['inspect'],
  ['stats', '--no-stream'],
  ['system', 'df'],
  ['volume', 'ls'],
  ['volume', 'inspect'],
  ['image', 'ls'],
  ['events'],
  ['start'],
  ['stop'],
  ['volume', 'rm']
];

/** Só eventos que mudam a lista (o `health_status` periódico não entra). */
const EVENT_FILTERS = ['create', 'destroy', 'start', 'stop', 'die', 'rename', 'pause', 'unpause', 'mount', 'unmount'].flatMap(
  (event) => ['--filter', `event=${event}`]
);

/** Nome de container ou volume como o Docker aceita; nunca começa com "-" (não vira opção). */
const DOCKER_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,254}$/;

export function isAllowedDockerCommand(args: ReadonlyArray<string>): boolean {
  return DOCKER_COMMANDS.some((allowed) => allowed.every((part, at) => args[at] === part));
}

function checkedName(name: string): string {
  if (!DOCKER_NAME.test(name)) {
    throw new Error('Nome inválido para o Docker.');
  }
  return name;
}

/** Erro do CLI em português curto: a última linha do stderr ("Error response from daemon: ..."). */
export function dockerErrorMessage(error: unknown): string {
  const stderr = (error as { stderr?: unknown }).stderr;
  const lines = (typeof stderr === 'string' ? stderr : '').trim().split('\n');
  const last = (lines[lines.length - 1] ?? '').replace(/^Error response from daemon:\s*/, '');
  if (/volume is in use/i.test(last)) {
    return 'O volume está preso a um container desligado; o Docker só o apaga depois que esse container for removido.';
  }
  return last ? `Docker: ${last}` : 'O Docker não respondeu.';
}

/** Containers, volumes e imagens pelo CLI do Docker; sem Docker (não instalado ou parado), "indisponível". */
export class DockerCliResourcesAdapter implements DockerGateway, DockerControlGateway, DockerEventsGateway {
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

  /** Religa o mesmo container (mesmos volumes e dados). */
  public async start(container: string): Promise<void> {
    await this.act(['start', checkedName(container)]);
  }

  /** Desliga sem remover: o container e os volumes continuam. */
  public async stop(container: string): Promise<void> {
    await this.act(['stop', checkedName(container)]);
  }

  public async removeVolume(volume: string): Promise<void> {
    await this.act(['volume', 'rm', checkedName(volume)]);
  }

  /** `docker events` enquanto alguém observa; cada evento zera o cache de volumes. */
  public watch(onChange: () => void): DockerWatch {
    const child = this.dockerStream(['events', '--format', '{{json .}}', '--filter', 'type=container', '--filter', 'type=volume', ...EVENT_FILTERS]);
    child.stdout?.on('data', () => {
      this.volumes = null;
      onChange();
    });
    // Sem Docker o processo sai: a tela continua lendo a cada 4 s.
    child.on('error', () => undefined);
    return { stop: () => void child.kill() };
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

  private async act(args: ReadonlyArray<string>): Promise<void> {
    try {
      // `stop` espera o container sair (até 10 s do Docker) antes de matar.
      await this.docker(args, 30_000);
    } catch (error: unknown) {
      throw new Error(dockerErrorMessage(error));
    } finally {
      this.volumes = null;
    }
  }

  private async docker(args: ReadonlyArray<string>, timeout = 15_000): Promise<string> {
    if (!isAllowedDockerCommand(args)) {
      throw new Error(`Comando do Docker fora da lista: ${args.slice(0, 2).join(' ')}`);
    }
    const { stdout } = await execFileAsync(this.dockerBinary, [...args], { timeout, maxBuffer: 16 * 1024 * 1024 });
    return stdout;
  }

  private dockerStream(args: ReadonlyArray<string>): ChildProcess {
    if (!isAllowedDockerCommand(args)) {
      throw new Error(`Comando do Docker fora da lista: ${args.slice(0, 2).join(' ')}`);
    }
    return spawn(this.dockerBinary, [...args], { stdio: ['ignore', 'pipe', 'ignore'] });
  }
}
