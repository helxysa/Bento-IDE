import { type ContainerInfo, type ImageInfo, type VolumeInfo } from '@bento/core-domain';
import { z } from 'zod';

const UNITS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  tb: 1e12,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4
};

/** "135.3MB", "3.863MiB", "0B" → bytes; null para "N/A" ou texto desconhecido. */
export function parseDockerSize(text: string): number | null {
  const match = /^\s*([\d.]+)\s*([a-z]+)\s*$/i.exec(text);
  const unit = match ? UNITS[(match[2] ?? '').toLowerCase()] : undefined;
  return match && unit !== undefined ? Math.round(Number(match[1]) * unit) : null;
}

/** "a=1,b=x,y" do `--format` não serve (valor com vírgula); aqui só se lê rótulo sem vírgula no valor. */
export function labelOf(labels: string, key: string): string | null {
  const found = labels.split(',').find((item) => item.startsWith(`${key}=`));
  return found ? found.slice(key.length + 1) : null;
}

/** Referência como o `image ls` mostra (`alpine` → `alpine:latest`). */
export function normalizeImageReference(reference: string): string {
  const name = reference.split('/').pop() ?? reference;
  return name.includes(':') || reference.includes('@') ? reference : `${reference}:latest`;
}

const portBinding = z.object({ HostIp: z.string().optional(), HostPort: z.string().optional() });
const inspectSchema = z.array(
  z.object({
    Id: z.string(),
    Name: z.string(),
    RestartCount: z.number().optional(),
    Config: z.object({ Image: z.string(), Labels: z.record(z.string()).nullable().optional() }),
    State: z.object({ Status: z.string(), StartedAt: z.string().optional(), Health: z.object({ Status: z.string() }).optional() }),
    NetworkSettings: z.object({ Ports: z.record(z.array(portBinding).nullable()).nullable().optional() }).optional(),
    Mounts: z.array(z.object({ Type: z.string(), Name: z.string().optional() })).optional()
  })
);

function portsOf(ports: Record<string, ReadonlyArray<z.infer<typeof portBinding>> | null> | null | undefined): string[] {
  return Object.entries(ports ?? {}).flatMap(([container, bindings]) => {
    const published = [...new Set((bindings ?? []).map((binding) => binding.HostPort).filter((port): port is string => Boolean(port)))];
    return published.length > 0 ? published.map((host) => `${host}→${container}`) : [container];
  });
}

export interface ContainerStats {
  readonly cpuPercent: number | null;
  readonly memoryBytes: number | null;
}

type InspectItem = z.infer<typeof inspectSchema>[number];

function composeOf(labels: Record<string, string>) {
  return {
    composeProject: labels['com.docker.compose.project'] ?? null,
    service: labels['com.docker.compose.service'] ?? null,
    workingDir: labels['com.docker.compose.project.working_dir'] ?? null
  };
}

function stateOf(item: InspectItem) {
  const running = item.State.Status === 'running';
  return {
    state: item.State.Status,
    health: item.State.Health?.Status ?? null,
    startedAt: running ? (item.State.StartedAt ?? null) : null,
    restartCount: item.RestartCount ?? 0
  };
}

function volumesOf(item: InspectItem): string[] {
  return (item.Mounts ?? []).flatMap((mount) => (mount.Type === 'volume' && mount.Name ? [mount.Name] : []));
}

/** Saída de `docker inspect <ids>`; CPU e RAM vêm do `docker stats` (chave: id curto de 12). */
export function parseInspect(output: string, stats: ReadonlyMap<string, ContainerStats>): ContainerInfo[] {
  return inspectSchema.parse(JSON.parse(output)).map((item) => {
    const usage = stats.get(item.Id.slice(0, 12));
    return {
      name: item.Name.replace(/^\//, ''),
      image: normalizeImageReference(item.Config.Image),
      ...stateOf(item),
      ports: portsOf(item.NetworkSettings?.Ports),
      ...composeOf(item.Config.Labels ?? {}),
      volumes: volumesOf(item),
      cpuPercent: usage?.cpuPercent ?? null,
      memoryBytes: usage?.memoryBytes ?? null
    };
  });
}

function jsonLines(output: string): unknown[] {
  return output
    .split('\n')
    .filter((line) => line.trim().startsWith('{'))
    .map((line) => JSON.parse(line) as unknown);
}

const statsLine = z.object({ ID: z.string(), CPUPerc: z.string(), MemUsage: z.string() });

/** `docker stats --no-stream --format '{{json .}}'`: CPU em % e RAM usada (antes da "/"). */
export function parseStats(output: string): Map<string, ContainerStats> {
  return new Map(
    jsonLines(output).map((line) => {
      const row = statsLine.parse(line);
      const cpu = Number.parseFloat(row.CPUPerc);
      return [row.ID.slice(0, 12), { cpuPercent: Number.isFinite(cpu) ? cpu : null, memoryBytes: parseDockerSize(row.MemUsage.split('/')[0] ?? '') }];
    })
  );
}

const dfSchema = z.object({
  Volumes: z.array(z.object({ Name: z.string(), Labels: z.string().optional(), Links: z.string().optional(), Size: z.string().optional() })).nullable()
});

/** `docker system df -v --format '{{json .}}'`: volumes com tamanho e quantos containers usam. */
export function parseSystemDfVolumes(output: string): VolumeInfo[] {
  return (dfSchema.parse(JSON.parse(output)).Volumes ?? []).map((volume) => ({
    name: volume.Name,
    composeProject: labelOf(volume.Labels ?? '', 'com.docker.compose.project'),
    sizeBytes: parseDockerSize(volume.Size ?? ''),
    inUse: Number(volume.Links ?? '0') > 0
  }));
}

const imageLine = z.object({ Repository: z.string(), Tag: z.string(), Size: z.string() });

/** `docker image ls --format '{{json .}}'`. */
export function parseImages(output: string): ImageInfo[] {
  return jsonLines(output).map((line) => {
    const row = imageLine.parse(line);
    return { reference: `${row.Repository}:${row.Tag}`, sizeBytes: parseDockerSize(row.Size) };
  });
}
