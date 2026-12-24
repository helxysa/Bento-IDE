import { classifyContainer, type LinkContext } from './ContainerLinking';
import { dockerAction, type ReclaimItem } from './ReclaimItem';
import { type ContainerInfo, type DockerSnapshot, type ImageInfo } from './ResourcePorts';

const shortId = (id: string) => id.replace(/^sha256:/, '').slice(0, 12);

/** Imagens que nenhum container (ligado ou parado) usa, juntas pelo id; sem o id de todo container, nenhuma (na dúvida, não oferece). */
function unusedImages(containers: ReadonlyArray<ContainerInfo>, images: ReadonlyArray<ImageInfo>): Map<string, ImageInfo[]> {
  if (containers.some((item) => !item.imageId)) {
    return new Map();
  }
  const used = new Set(containers.map((item) => shortId(item.imageId ?? '')));
  const byId = new Map<string, ImageInfo[]>();
  for (const image of images.filter((item) => item.id && !used.has(shortId(item.id)))) {
    byId.set(shortId(image.id ?? ''), [...(byId.get(shortId(image.id ?? '')) ?? []), image]);
  }
  return byId;
}

function imageItem(id: string, images: ReadonlyArray<ImageInfo>): ReclaimItem {
  const tagged = images.filter((image) => !image.reference.startsWith('<none>'));
  const references = tagged.length > 0 ? tagged.map((image) => image.reference) : [id];
  return {
    id: `image:${id}`,
    scope: 'machine',
    tag: 'safe',
    title: tagged.length > 0 ? references.join(', ') : `Imagem sem nome ${id}`,
    detail: 'Imagem sem nenhum container',
    sizeBytes: images[0]?.sizeBytes ?? null,
    action: dockerAction({ images: references })
  };
}

function stoppedContainerItem(container: ContainerInfo): ReclaimItem {
  return {
    id: `container:${container.name}`,
    scope: 'machine',
    tag: 'check',
    title: container.name,
    detail: `Container parado, fora do projeto · ${container.image}`,
    sizeBytes: container.sizeBytes ?? null,
    action: dockerAction({ containers: [container.name] })
  };
}

/**
 * Limpeza geral do Docker (fora do projeto): cache de build sem uso, containers parados de fora do
 * projeto (os do projeto aparecem nos itens dele) e imagens sem nenhum container.
 */
export function dockerCleanupItems(snapshot: DockerSnapshot, context: LinkContext): ReclaimItem[] {
  if (!snapshot.available) {
    return [];
  }
  const cache = snapshot.buildCacheBytes ?? 0;
  const buildCache: ReclaimItem[] =
    cache > 0
      ? [{ id: 'build-cache', scope: 'machine', tag: 'safe', title: 'Cache de build', detail: 'Sem uso; o próximo build refaz o que faltar', sizeBytes: cache, action: dockerAction({ buildCache: true }) }]
      : [];
  const stopped = snapshot.containers.filter((item) => item.state !== 'running' && classifyContainer(item, context).kind === 'outside');
  const images = [...unusedImages(snapshot.containers, snapshot.images)].map(([id, items]) => imageItem(id, items));
  return [...buildCache, ...stopped.map(stoppedContainerItem), ...images];
}
