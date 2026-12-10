import { type FormEvent, useEffect, useState } from 'react';
import { type WorkspaceDto } from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { PillButton, TextInput } from '../../../shared/ui';

export interface CreateWorkspaceModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onCreate: (name: string) => Promise<IpcResponse<WorkspaceDto>>;
}

export function CreateWorkspaceModal({
  open,
  onClose,
  onCreate
}: CreateWorkspaceModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    setName('');
    setError(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const response = await onCreate(name);
    setSubmitting(false);

    if (!response.ok) {
      setError(response.error.message);
      return;
    }

    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-workspace-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#1e2026] p-5 shadow-2xl"
      >
        <h2 id="create-workspace-title" className="text-sm font-semibold text-zinc-100">
          Nova Workspace
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Informe apenas um nome para agrupar seus projetos e sessões.
        </p>

        <div className="mt-4">
          <TextInput
            id="workspace-name-input"
            label="Nome da Workspace"
            placeholder="Ex.: Falcon"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={error}
            autoFocus
            maxLength={60}
            data-testid="workspace-name-input"
          />
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <PillButton variant="secondary" onClick={onClose}>
            Cancelar
          </PillButton>
          <PillButton
            type="submit"
            disabled={submitting}
            data-testid="create-workspace-submit"
          >
            {submitting ? 'Criando...' : 'Criar Workspace'}
          </PillButton>
        </div>
      </form>
    </div>
  );
}
