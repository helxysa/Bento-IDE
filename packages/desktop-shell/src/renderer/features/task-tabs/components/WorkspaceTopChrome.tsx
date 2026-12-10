import { type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { type ProjectDto } from '@bento/core-domain';
import { type IdeMenuActions, IdeMenuBar } from './IdeMenuBar';

export interface WorkspaceTopChromeProps {
  readonly activeProject: ProjectDto;
  readonly activeFileName: string | null;
  readonly menuActions: IdeMenuActions;
  readonly onBackToOverview: () => void;
  readonly rightSlot?: ReactNode;
}

export function WorkspaceTopChrome({
  activeProject,
  activeFileName,
  menuActions,
  onBackToOverview,
  rightSlot
}: WorkspaceTopChromeProps) {
  const centerLabel = activeFileName
    ? `${activeProject.name} - ${activeFileName}`
    : activeProject.name;

  return (
    <header className="bento-drag relative flex h-9 items-center justify-between gap-2 border-b border-white/[0.07] bg-[#1b1d23] px-2">
      <div className="bento-no-drag flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onBackToOverview}
          title="Voltar para Workspaces"
          aria-label="Voltar para Workspaces"
          data-testid="back-to-overview-button"
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-zinc-100"
        >
          <ArrowLeft size={13} strokeWidth={1.6} />
        </button>
        <IdeMenuBar {...menuActions} />
      </div>

      <div
        data-testid="navbar-active-context"
        className="pointer-events-none absolute left-1/2 max-w-[34%] -translate-x-1/2 truncate text-[11px] font-normal text-zinc-400"
      >
        {centerLabel}
      </div>

      {rightSlot}
    </header>
  );
}
