import { type ProjectDto, type WorkspaceColor, type WorkspaceDto } from '@bento/core-domain';
import { type AgentTarget } from '../../agents';
import { type AgentFocusRequest } from '../hooks/useAgentFocus';

export interface ProjectIdeShellPageProps {
  readonly workspace: WorkspaceDto;
  readonly project: ProjectDto;
  readonly onSelectProject: (project: ProjectDto) => void;
  readonly onBackToOverview: (options?: { readonly create: boolean }) => void;
  /** Pedido vindo da lateral ou do Quadro: abrir esta aba com o terminal do Claude. */
  readonly focusRequest?: AgentFocusRequest | null;
  readonly onFocusHandled?: () => void;
  readonly onOpenAgent: (target: AgentTarget) => void;
  /** Quadro de outro workspace, pedido pela lateral: entra nele e abre abaixo das abas. */
  readonly onOpenBoardIn: (workspaceId: string, projectId: string | null) => void;
  readonly boardRequest?: string | null;
  readonly onBoardShown?: () => void;
  readonly onColorChanged: (workspaceId: string, color: WorkspaceColor | null) => void;
}
