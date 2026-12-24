import { type ReclaimItemDto } from '@bento/core-domain';
import { type ResourceConfirmation } from './ResourceConfirmModal';

function listed(what: string, names: ReadonlyArray<string>): string | null {
  return names.length > 0 ? `${what}: ${names.join(', ')}.` : null;
}

/** O que sai, em português, a partir da ação que o main propôs (o main confere de novo ao executar). */
export function reclaimDescription(item: ReclaimItemDto): string {
  const action = item.action;
  if (!action) {
    return '';
  }
  if (action.kind === 'worktree') {
    return 'A pasta sai do disco (git worktree remove). A branch continua, com os commits.';
  }
  return [
    listed('Containers parados apagados', action.containers),
    listed('Volumes apagados', action.volumes),
    listed('Imagens sem container apagadas', action.images),
    action.buildCache ? 'Cache de build sem uso apagado; o próximo build refaz o que faltar.' : null
  ]
    .filter((part): part is string => part !== null)
    .join(' ');
}

/** Confirmação de "O que dá para liberar"; volume avisa que os dados se perdem. */
export function reclaimConfirmation(item: ReclaimItemDto, onConfirm: () => void): ResourceConfirmation {
  const volumes = item.action?.kind === 'remove-docker' ? item.action.volumes.length : 0;
  return {
    title: 'Liberar espaço',
    target: item.title,
    description: reclaimDescription(item),
    warning: volumes > 0 ? 'Os dados guardados nos volumes (banco, arquivos) são apagados de vez.' : null,
    confirmLabel: 'Apagar',
    onConfirm
  };
}
