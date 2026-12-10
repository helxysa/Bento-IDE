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

/** Grade responsiva sem media query: de 1 a 4 colunas de pelo menos 280px, conforme a largura. */
export function WorkspaceGrid({ controller, onOpenProject, onConfigureBranches, onRequestDeletion }: WorkspaceGridProps) {
  const openProject = (workspace: WorkspaceDto, project: ProjectDto | undefined): void => {
    if (project && onOpenProject) {
      onOpenProject(workspace, project);
    }
  };
  return (
    <main className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] items-start gap-3" data-testid="workspace-grid">
      {controller.workspaces.map((workspace) => (
        <WorkspaceCard
          key={workspace.id}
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
