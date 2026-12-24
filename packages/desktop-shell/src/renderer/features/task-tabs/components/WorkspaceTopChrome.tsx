import { type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { type ProjectDto } from '@bento/core-domain';
import { WorkspaceColorEdge, WorkspaceReminders } from '../../../shared/ui';
import { AppUpdateNotice } from '../../app-release';
import { type IdeMenuActions, IdeMenuBar } from './IdeMenuBar';

export interface WorkspaceTopChromeProps {
  readonly activeProject: ProjectDto;
  readonly activeFileName: string | null;
  readonly menuActions: IdeMenuActions;
  readonly onBackToOverview: () => void;
  readonly rightSlot?: ReactNode;
  /** Linha de cor do workspace, fina no topo da barra. */
  readonly workspaceColor?: string | null | undefined;
  /** Lembretes do workspace (ícone com bolinha à direita). */
  readonly reminders?: { readonly workspaceId: string; readonly workspaceName: string; readonly list: ReadonlyArray<string> | undefined } | undefined;
  /** Aba ativa: onde o app reabre depois do "Reiniciar agora" do aviso de versão nova. */
  readonly activeTabId?: string | null;
}

export function WorkspaceTopChrome({
  activeProject,
  activeFileName,
  menuActions,
  onBackToOverview,
  rightSlot,
  workspaceColor,
  reminders,
  activeTabId = null
}: WorkspaceTopChromeProps) {
  const centerLabel = activeFileName
    ? `${activeProject.name} - ${activeFileName}`
    : activeProject.name;

  return (
    <header className="bento-drag relative flex h-9 items-center justify-between gap-2 border-b border-white/[0.07] bg-[#1b1d23] px-2">
      <WorkspaceColorEdge color={workspaceColor} side="top" />
      <div className="bento-no-drag flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onBackToOverview}
          title="Voltar para Workspaces"
          aria-label="Voltar para Workspaces"
          data-testid="back-to-overview-button"
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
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

      <div className="bento-no-drag ml-auto flex items-center gap-2">
        <AppUpdateNotice tabId={activeTabId} />
        {reminders ? <WorkspaceReminders workspaceId={reminders.workspaceId} workspaceName={reminders.workspaceName} reminders={reminders.list} /> : null}
        {rightSlot}
      </div>
    </header>
  );
}
