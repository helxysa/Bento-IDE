import { Plus } from 'lucide-react';
import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { PillButton } from '../../../shared/ui';

export type PendingDeletion =
  | { readonly kind: 'workspace'; readonly workspace: WorkspaceDto }
  | { readonly kind: 'project'; readonly workspace: WorkspaceDto; readonly project: ProjectDto };

interface DeletionCopy {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

export function getDeletionCopy(pending: PendingDeletion | null): DeletionCopy {
  if (!pending) {
    return { title: '', description: '', confirmLabel: 'Confirmar' };
  }
  if (pending.kind === 'workspace') {
    return {
      title: `Excluir workspace "${pending.workspace.name}"?`,
      description:
        'A workspace sai da Bento IDE e as abas dos projetos dela são fechadas (worktrees e branches bento/... removidas). Se alguma aba tiver alteração não commitada, nada é excluído. As pastas dos projetos não são apagadas.',
      confirmLabel: 'Excluir workspace'
    };
  }
  return {
    title: `Remover projeto "${pending.project.name}"?`,
    description:
      'O vínculo com esta pasta sai da workspace e as abas dele são fechadas (worktrees e branches bento/... removidas). Se alguma aba tiver alteração não commitada, nada é removido. A pasta do projeto não é apagada.',
    confirmLabel: 'Remover projeto'
  };
}

export function EmptyWorkspacesState({ onCreateClick }: { readonly onCreateClick: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.015] py-16 text-center">
      <p className="text-sm font-medium text-zinc-200">Nenhuma Workspace criada ainda</p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-zinc-500">
        Crie sua primeira Workspace informando apenas um nome e vincule quantas pastas de projetos
        quiser.
      </p>
      <div className="mt-5">
        <PillButton onClick={onCreateClick}>
          <Plus size={14} strokeWidth={1.8} />
          <span>Criar primeira Workspace</span>
        </PillButton>
      </div>
    </div>
  );
}
