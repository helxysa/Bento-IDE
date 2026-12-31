import { Shapes } from 'lucide-react';
import { type AgentWorkspaceDto, type WorkspaceColor } from '@bento/core-domain';
import { FOCUS_RING, WorkspaceOrganizeMenu, WorkspaceReminders } from '../../../shared/ui';

export interface SidebarOrganize {
  readonly canMoveUp: boolean;
  readonly canMoveDown: boolean;
  readonly onMove: (delta: -1 | 1) => void;
  readonly onColor: (color: WorkspaceColor | null) => void;
}

/** Na lateral os controles têm a altura da linha e não passam para o vizinho. */
const SIZE = 'h-8 w-6';
const BUTTON = `flex ${SIZE} shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100 ${FOCUS_RING}`;

/** Lembretes, Ordem e cor e Quadro do workspace, à direita do nome. */
export function SidebarWorkspaceActions({ workspace, organize, onOpenBoard }: { readonly workspace: AgentWorkspaceDto; readonly organize: SidebarOrganize; readonly onOpenBoard: () => void }) {
  const { workspaceId, workspaceName } = workspace;
  return (
    <>
      <WorkspaceReminders workspaceId={workspaceId} workspaceName={workspaceName} reminders={workspace.reminders} testIdPrefix="sidebar-" buttonSize={SIZE} />
      <WorkspaceOrganizeMenu workspaceName={workspaceName} color={(workspace.color as WorkspaceColor | null) ?? null} testId={`sidebar-organize-workspace-${workspaceName}`} buttonSize={SIZE} closeOnChoose {...organize} />
      <button type="button" onClick={onOpenBoard} aria-label={`Quadro de ${workspaceName}`} title="Quadro" data-testid={`sidebar-open-board-${workspaceName}`} className={BUTTON}>
        <Shapes size={12} strokeWidth={1.6} />
      </button>
    </>
  );
}
