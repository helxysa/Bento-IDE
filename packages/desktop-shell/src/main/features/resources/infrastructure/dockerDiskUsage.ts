import { type VolumeInfo } from '@bento/core-domain';
import { z } from 'zod';
import { labelOf, parseDockerSize } from './dockerParsers';

const dfSchema = z.object({
  Volumes: z.array(z.object({ Name: z.string(), Labels: z.string().optional(), Links: z.string().optional(), Size: z.string().optional() })).nullable(),
  Containers: z.array(z.object({ Names: z.string(), Size: z.string().optional() })).nullable().optional(),
  BuildCache: z.array(z.object({ InUse: z.union([z.string(), z.boolean()]).optional(), Size: z.string().optional() })).nullable().optional()
});

export interface DockerDiskUsage {
  readonly volumes: VolumeInfo[];
  /** Camada de escrita de cada container, pelo nome. */
  readonly containerSizes: ReadonlyMap<string, number | null>;
  /** Cache de build que nenhum build em andamento usa (o que o `builder prune --all` libera). */
  readonly buildCacheBytes: number | null;
}

/** `docker system df -v --format '{{json .}}'`: volumes (tamanho, uso, nome no compose), containers e cache de build. */
export function parseSystemDf(output: string): DockerDiskUsage {
  const parsed = dfSchema.parse(JSON.parse(output));
  const volumes = (parsed.Volumes ?? []).map((volume) => ({
    name: volume.Name,
    composeProject: labelOf(volume.Labels ?? '', 'com.docker.compose.project'),
    composeVolume: labelOf(volume.Labels ?? '', 'com.docker.compose.volume'),
    sizeBytes: parseDockerSize(volume.Size ?? ''),
    inUse: Number(volume.Links ?? '0') > 0
  }));
  const containerSizes = new Map((parsed.Containers ?? []).map((item) => [item.Names, parseDockerSize(item.Size ?? '')] as const));
  const free = (parsed.BuildCache ?? []).filter((entry) => String(entry.InUse) !== 'true');
  const buildCacheBytes = parsed.BuildCache ? free.reduce((total, entry) => total + (parseDockerSize(entry.Size ?? '') ?? 0), 0) : null;
  return { volumes, containerSizes, buildCacheBytes };
}
