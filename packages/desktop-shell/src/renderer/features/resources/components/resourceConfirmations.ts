import { type ProjectVolumeDto, type WorktreeResourceDto } from '@bento/core-domain';
import { type ResourceConfirmation } from './ResourceConfirmModal';

/** Texto da confirmação de apagar worktree; suja avisa que as alterações se perdem (vai com `force`). */
export function worktreeConfirmation(worktree: WorktreeResourceDto, onConfirm: (force: boolean) => void): ResourceConfirmation {
  return {
    title: 'Apagar worktree',
    target: worktree.label,
    description: `A pasta sai do disco (git worktree remove). A branch ${worktree.branchName ?? ''} continua, com os commits.`.replace('  ', ' '),
    warning: worktree.dirty ? 'Tem alterações não commitadas: elas serão perdidas.' : null,
    confirmLabel: worktree.dirty ? 'Apagar mesmo assim' : 'Apagar',
    onConfirm: () => onConfirm(worktree.dirty)
  };
}

export function volumeConfirmation(volume: ProjectVolumeDto, onConfirm: () => void): ResourceConfirmation {
  return {
    title: 'Apagar volume',
    target: volume.name,
    description: 'Os dados guardados nesse volume (banco, arquivos) são apagados de vez.',
    warning: null,
    confirmLabel: 'Apagar',
    onConfirm
  };
}
