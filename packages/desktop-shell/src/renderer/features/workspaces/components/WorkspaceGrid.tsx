import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { useViewPreload } from '../../task-tabs';
import { useDragOrder } from '../hooks/useDragOrder';
import { type WorkspacesControllerState } from '../hooks/useWorkspacesController';
import { movedOrder } from '../model/workspaceOrder';
import { type MainBranchesTarget } from './MainBranchesModal';
import { WorkspaceCard } from './WorkspaceCard';
import { type PendingDeletion } from './WorkspacesOverviewParts';

export interface WorkspaceGridProps {
  readonly controller: WorkspacesControllerState;
  readonly onOpenProject?: ((workspace: WorkspaceDto, project: ProjectDto) => void) | undefined;
  readonly onConfigureBranches: (target: MainBranchesTarget) => void;
  readonly onRequestDeletion: (pending: PendingDeletion) => void;
}

/** Grade responsiva sem media query: de 1 a 4 colunas de pelo menos 280px, conforme a largura. */
export function WorkspaceGrid({ controller, onOpenProject, onConfigureBranches, onRequestDeletion }: WorkspaceGridProps) {
  const ids = controller.workspaces.map((workspace) => workspace.id);
  const drag = useDragOrder(ids, (next) => void controller.reorderWorkspaces(next));
  const preload = useViewPreload();
  const byId = new Map(controller.workspaces.map((workspace) => [workspace.id, workspace]));
  const ordered = drag.order.flatMap((id) => byId.get(id) ?? []);
  const reorder = (id: string, target: { readonly delta: number }) => {
    const next = movedOrder(ids, id, target);
    if (next.join() !== ids.join()) {
      void controller.reorderWorkspaces(next);
    }
  };
  const openProject = (workspace: WorkspaceDto, project: ProjectDto | undefined): void => {
    if (project && onOpenProject) {
      onOpenProject(workspace, project);
    }
  };
  return (
    <main
      className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] items-start gap-3"
      data-testid="workspace-grid"
      // Soltar em qualquer ponto da grade (também no vão entre cartões) grava a ordem prévia.
      onDragOver={(event) => drag.draggingId && event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        drag.drop();
      }}
    >
      {ordered.map((workspace, index) => (
        <WorkspaceCard
          key={workspace.id}
          organize={{
            canMoveUp: index > 0,
            canMoveDown: index < ids.length - 1,
            onMove: (delta) => reorder(workspace.id, { delta }),
            onColor: (color) => void controller.setWorkspaceColor(workspace.id, color)
          }}
          drag={{
            dragging: drag.draggingId === workspace.id,
            onDragStart: () => drag.start(workspace.id),
            onDragOver: () => drag.over(workspace.id),
            // Fim sem soltar na grade (fora dela ou Esc): volta à ordem gravada.
            onDragEnd: drag.cancel
          }}
          workspace={workspace}
          // O clique no cartão abre o primeiro projeto: a pré-carga é a da aba dele.
          hover={{ onEnter: () => preload.onHoverProject(workspace.projects[0]?.id), onLeave: preload.onLeave }}
          isSelected={controller.selectedWorkspaceId === workspace.id}
          selectedProjectId={controller.selectedProjectId}
          onSelectWorkspace={() => {
            controller.selectWorkspace(workspace.id);
            openProject(workspace, workspace.projects[0]);
          }}
          onSelectProject={(projectId) => {
            controller.selectProject(workspace.id, projectId);
            openProject(workspace, workspace.projects.find((item) => item.id === projectId));
          }}
          onAttachProject={() =>
            void controller.pickAndAttachProject(workspace.id).then((project) => {
              if (project) {
                onConfigureBranches({ workspaceId: workspace.id, project });
              }
            })
          }
          onConfigureBranches={(project) => onConfigureBranches({ workspaceId: workspace.id, project })}
          onRequestRemoveProject={(project) => onRequestDeletion({ kind: 'project', workspace, project })}
          onRequestDeleteWorkspace={() => onRequestDeletion({ kind: 'workspace', workspace })}
        />
      ))}
    </main>
  );
}
