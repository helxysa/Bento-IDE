import { type LinkContext } from './ContainerLinking';
import { dockerCleanupItems } from './DockerCleanup';
import { projectReclaimItems } from './ProjectReclaim';
import { type ReclaimItem, type ReclaimTag, type ReclaimWorktree } from './ReclaimItem';
import { type DockerSnapshot } from './ResourcePorts';

const TAG_ORDER: Record<ReclaimTag, number> = { safe: 0, check: 1, 'in-use': 2 };

/** Seguro, Confira e Em uso, cada etiqueta do maior para o menor (tamanho desconhecido no fim). */
export function sortReclaimItems(items: ReadonlyArray<ReclaimItem>): ReclaimItem[] {
  return [...items].sort((left, right) => TAG_ORDER[left.tag] - TAG_ORDER[right.tag] || (right.sizeBytes ?? -1) - (left.sizeBytes ?? -1));
}

/** Bloco "O que dá para liberar" da tela Recursos: o do projeto e a limpeza geral do Docker. */
export function buildReclaimItems(snapshot: DockerSnapshot, context: LinkContext, input: { readonly worktrees: ReadonlyArray<ReclaimWorktree>; readonly projectVolumes: ReadonlySet<string> }): ReclaimItem[] {
  const docker = snapshot.available
    ? projectReclaimItems({
        containers: snapshot.containers,
        volumes: snapshot.volumes.filter((volume) => input.projectVolumes.has(volume.name)),
        worktrees: input.worktrees,
        context
      })
    : projectReclaimItems({ containers: [], volumes: [], worktrees: input.worktrees, context });
  return sortReclaimItems([...docker, ...dockerCleanupItems(snapshot, context)]);
}
