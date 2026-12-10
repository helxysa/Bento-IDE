import { type TaskTabDto } from '@bento/core-domain';
import { ConfirmDialog } from '../../../shared/ui';

export interface DirtyWorktreeConfirmModalProps {
  readonly tab: TaskTabDto | null;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function DirtyWorktreeConfirmModal({
  tab,
  onConfirm,
  onCancel
}: DirtyWorktreeConfirmModalProps) {
  return (
    <ConfirmDialog
      open={tab !== null}
      title={tab ? `Alterações não salvas em "${tab.title}"` : ''}
      description="Esta aba possui arquivos modificados ou não commitados no worktree. Se você fechar agora, essas alterações não commitadas no worktree serão descartadas."
      confirmLabel="Descartar e fechar aba"
      cancelLabel="Manter aba aberta"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
