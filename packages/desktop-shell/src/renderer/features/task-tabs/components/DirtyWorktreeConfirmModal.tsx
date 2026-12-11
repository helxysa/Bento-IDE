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
      title={tab ? `Trabalho que seria perdido em "${tab.title}"` : ''}
      description="Esta aba tem arquivos não commitados ou commits que não estão em nenhuma outra branch. Se você fechar agora, a worktree e a branch bento/... da aba serão apagadas e esse trabalho será perdido."
      confirmLabel="Descartar e fechar aba"
      cancelLabel="Manter aba aberta"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
