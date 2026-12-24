import { useCallback, useEffect, useState } from 'react';
import { type ProjectResourcesDto, type WorktreeResourceDto } from '@bento/core-domain';
import { useProjectResources } from '../hooks/useProjectResources';
import { useResourceActions } from '../hooks/useResourceActions';
import { hideRemoved } from '../model/hideRemoved';
import { ContainersSection } from './ContainersSection';
import { reclaimConfirmation } from './reclaimConfirmation';
import { ReclaimSection } from './ReclaimSection';
import { ResourceConfirmModal, type ResourceConfirmation } from './ResourceConfirmModal';
import { volumeConfirmation, worktreeConfirmation } from './resourceConfirmations';
import { formatBytes } from './resourceFormat';
import { WorktreesSection } from './WorktreesSection';

export interface ResourcesModalProps {
  readonly open: boolean;
  /** Aba ativa: a tela mostra o projeto dela. */
  readonly tabId: string | null;
  readonly onClose: () => void;
  /** Entrar numa worktree da lista (aba dela ou aba nova nela). */
  readonly onEnterWorktree: (worktree: WorktreeResourceDto) => void;
}

function summaryOf(resources: ProjectResourcesDto | null, fromCache: boolean): string {
  if (!resources) {
    return 'Lendo…';
  }
  const disk = resources.diskBytes === null ? 'disco calculando…' : `${formatBytes(resources.diskBytes)} em disco`;
  const summary = `${resources.worktrees.length} worktrees · ${disk} · ${formatBytes(resources.memoryBytes)} de RAM`;
  return fromCache ? `${summary} · atualizando…` : summary;
}

/** Tela "Recursos": worktrees e containers do projeto da aba ativa, com ligar/desligar e apagar. Lê só enquanto aberta. */
export function ResourcesModal({ open, tabId, onClose, onEnterWorktree }: ResourcesModalProps) {
  const { resources, error, fromCache, refresh } = useProjectResources(open, tabId);
  const actions = useResourceActions(tabId, refresh);
  const [confirmation, setConfirmation] = useState<ResourceConfirmation | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const cancelConfirmation = useCallback(() => setConfirmation(null), []);

  useEffect(() => {
    if (!open) {
      setConfirmation(null);
      return undefined;
    }
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 4000);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }
  const confirmThen = (next: ResourceConfirmation) =>
    setConfirmation({
      ...next,
      onConfirm: () => {
        setConfirmation(null);
        next.onConfirm();
      }
    });
  const message = error ?? actions.actionError;
  const shown = resources ? hideRemoved(resources, actions.removed, Date.now()) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recursos"
      data-testid="resources-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex h-[min(84vh,calc(100vh-2rem))] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-white/[0.14] bg-[#181a1f] text-[11px] shadow-2xl"
      >
        <header className="flex h-9 shrink-0 items-center gap-1 border-b border-white/[0.08] bg-[#1b1d23] px-1.5">
          <span className="flex h-6 shrink-0 items-center rounded-md bg-violet-300 px-2.5 font-medium text-zinc-900">Recursos</span>
          <span className="flex h-6 flex-1 items-center truncate px-2.5 text-zinc-300" data-testid="resources-summary">
            {summaryOf(resources, fromCache)}
          </span>
          <button
            type="button"
            aria-label="Fechar Recursos"
            onClick={onClose}
            className="h-6 w-6 shrink-0 cursor-pointer rounded-md text-zinc-500 hover:text-zinc-100"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {message ? <p role="alert" className="text-rose-300">{message}</p> : null}
          {shown ? (
            <>
              <ReclaimSection
                items={shown.reclaim}
                pending={actions.pending}
                onReclaim={(item) => confirmThen(reclaimConfirmation(item, () => actions.reclaim(item.id)))}
              />
              <WorktreesSection
                worktrees={shown.worktrees}
                pending={actions.pending}
                onEnter={(worktree) => {
                  onClose();
                  onEnterWorktree(worktree);
                }}
                onRemove={(worktree) => confirmThen(worktreeConfirmation(worktree, (force) => actions.removeWorktree(worktree.directory, force)))}
              />
              <ContainersSection
                docker={shown.docker}
                now={now}
                pending={actions.pending}
                onToggle={actions.setContainerRunning}
                onRemoveVolume={(volume) => confirmThen(volumeConfirmation(volume, () => actions.removeVolume(volume.name)))}
              />
            </>
          ) : null}
        </div>
      </div>
      <ResourceConfirmModal confirmation={confirmation} onCancel={cancelConfirmation} />
    </div>
  );
}
