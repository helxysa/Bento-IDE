import { useState } from 'react';
import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { type WorkspacesControllerState } from '../hooks/useWorkspacesController';
import { type MainBranchesTarget } from './MainBranchesModal';
import { WorkspaceCard } from './WorkspaceCard';
import { type PendingDeletion } from './WorkspacesOverviewParts';

export interface WorkspaceGridProps {
  readonly controller: WorkspacesControllerState;
  readonly onOpenProject?: ((workspace: WorkspaceDto, project: ProjectDto) => void) | undefined;
  readonly onConfigureBranches: (target: MainBranchesTarget) => void;
  readonly onRequestDeletion: (pending: PendingDeletion) => void;
}

/** Lista com `id` movido para a posição de `targetId` (ou deslocado `delta` casas). */
export function movedOrder(ids: ReadonlyArray<string>, id: string, target: { readonly targetId: string } | { readonly delta: number }): string[] {
  const from = ids.indexOf(id);
  const to = 'targetId' in target ? ids.indexOf(target.targetId) : from + target.delta;
  if (from === -1 || to < 0 || to >= ids.length || to === from) {
    return [...ids];
  }
  const next = ids.filter((item) => item !== id);
  next.splice(to, 0, id);
  return next;
}

/** Grade responsiva sem media query: de 1 a 4 colunas de pelo menos 280px, conforme a largura. */
export function WorkspaceGrid({ controller, onOpenProject, onConfigureBranches, onRequestDeletion }: WorkspaceGridProps) {
  const [dragging, setDragging] = useState<{ readonly id: string; readonly over: string | null } | null>(null);
  const ids = controller.workspaces.map((workspace) => workspace.id);
  const reorder = (id: string, target: { readonly targetId: string } | { readonly delta: number }) => {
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
    <main className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] items-start gap-3" data-testid="workspace-grid">
      {controller.workspaces.map((workspace, index) => (
        <WorkspaceCard
          key={workspace.id}
          organize={{
            canMoveUp: index > 0,
            canMoveDown: index < ids.length - 1,
            onMove: (delta) => reorder(workspace.id, { delta }),
            onColor: (color) => void controller.setWorkspaceColor(workspace.id, color)
          }}
          drag={{
            dropTarget: dragging !== null && dragging.over === workspace.id && dragging.id !== workspace.id,
            onDragStart: () => setDragging({ id: workspace.id, over: null }),
            onDragOver: () => setDragging((current) => (current && current.over !== workspace.id ? { ...current, over: workspace.id } : current)),
            onDrop: () => {
              if (dragging) {
                reorder(dragging.id, { targetId: workspace.id });
              }
              setDragging(null);
            },
            onDragEnd: () => setDragging(null)
          }}
          workspace={workspace}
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
