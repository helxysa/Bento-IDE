import { WorkspaceSidebar, type AgentTarget } from '../../agents';
import { type IdeBoardController } from '../hooks/useIdeBoard';
import { useRequestedBoard } from '../hooks/useRequestedBoard';
import { useViewAccent } from '../hooks/useViewAccent';
import { type ProjectIdeShellPageProps } from './ProjectIdeShellPageProps';

export interface ShellSidebarProps extends Pick<ProjectIdeShellPageProps, 'workspace' | 'project' | 'boardRequest' | 'onBoardShown' | 'onOpenBoardIn' | 'onColorChanged'> {
  readonly activeTabId: IdeBoardController['activeTabId'];
  /** Projeto da aba ativa: diz quando as abas já são as deste projeto. */
  readonly activeTabProjectId: string | undefined;
  readonly tabsKey: string;
  readonly board: { readonly toggle: () => void; readonly show: () => void };
  readonly onSelect: (target: AgentTarget) => void;
  readonly onBack: (options?: { readonly create: boolean }) => Promise<void>;
}

/** A lateral dentro da tela de abas, com o Quadro dela. */
export function ShellSidebar(props: ShellSidebarProps) {
  const { workspace, project, board } = props;
  useViewAccent(workspace.color ?? null, props.activeTabId);
  useRequestedBoard({ requested: props.boardRequest, workspaceId: workspace.id, ready: props.activeTabProjectId === project.id, show: board.show, onShown: props.onBoardShown });
  return (
    <WorkspaceSidebar
      current={{ workspaceId: workspace.id, projectId: project.id, tabId: props.activeTabId }}
      tabsKey={props.tabsKey}
      onSelect={props.onSelect}
      onNewWorkspace={() => void props.onBack({ create: true })}
      onShowAll={() => void props.onBack()}
      onOpenBoard={(workspaceId, projectId) => (workspaceId === workspace.id ? board.toggle() : props.onOpenBoardIn(workspaceId, projectId))}
      onColorChanged={props.onColorChanged}
    />
  );
}
