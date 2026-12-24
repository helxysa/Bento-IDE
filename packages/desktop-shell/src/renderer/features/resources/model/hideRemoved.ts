import { type ProjectResourcesDto } from '@bento/core-domain';

/** Quanto tempo um item apagado fica escondido esperando a leitura nova (o `docker system df` é lento). */
export const HIDE_REMOVED_MS = 60_000;

/** Alvos apagados com sucesso agora há pouco: nome do volume, pasta da worktree ou id do item a liberar. */
export type RemovedTargets = ReadonlyMap<string, number>;

/**
 * Esconde da tela o que acabou de ser apagado, sem esperar a releitura (que pode levar segundos).
 * Passado o prazo, o item volta se ainda existir: a tela nunca esconde algo que continua lá.
 */
export function hideRemoved(resources: ProjectResourcesDto, removed: RemovedTargets, now: number): ProjectResourcesDto {
  const hidden = new Set([...removed].filter(([, at]) => now - at < HIDE_REMOVED_MS).map(([key]) => key));
  if (hidden.size === 0) {
    return resources;
  }
  return {
    ...resources,
    reclaim: resources.reclaim.filter((item) => !hidden.has(item.id)),
    worktrees: resources.worktrees.filter((worktree) => !hidden.has(worktree.directory)),
    docker: { ...resources.docker, volumes: resources.docker.volumes.filter((volume) => !hidden.has(volume.name)) }
  };
}
