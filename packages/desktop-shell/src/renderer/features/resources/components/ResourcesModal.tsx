import { useEffect, useState } from 'react';
import { type ProjectResourcesDto } from '@bento/core-domain';
import { useProjectResources } from '../hooks/useProjectResources';
import { ContainersSection } from './ContainersSection';
import { formatBytes } from './resourceFormat';
import { WorktreesSection } from './WorktreesSection';

export interface ResourcesModalProps {
  readonly open: boolean;
  /** Aba ativa: a tela mostra o projeto dela. */
  readonly tabId: string | null;
  readonly onClose: () => void;
}

function summaryOf(resources: ProjectResourcesDto | null): string {
  if (!resources) {
    return 'Lendo…';
  }
  const disk = resources.diskBytes === null ? 'disco calculando…' : `${formatBytes(resources.diskBytes)} em disco`;
  return `${resources.worktrees.length} worktrees · ${disk} · ${formatBytes(resources.memoryBytes)} de RAM`;
}

/** Tela "Recursos": worktrees e containers do projeto da aba ativa. Só lê; lê só enquanto aberta. */
export function ResourcesModal({ open, tabId, onClose }: ResourcesModalProps) {
  const { resources, error } = useProjectResources(open, tabId);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!open) {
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
            {summaryOf(resources)}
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
          {error ? <p role="alert" className="text-rose-300">{error}</p> : null}
          {resources ? (
            <>
              <WorktreesSection worktrees={resources.worktrees} />
              <ContainersSection docker={resources.docker} now={now} />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
