import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { type AgentTarget } from '../../agents';
import { type AgentFocusRequest } from '../hooks/useAgentFocus';

export interface ProjectIdeShellPageProps {
  readonly workspace: WorkspaceDto;
  readonly project: ProjectDto;
  readonly onSelectProject: (project: ProjectDto) => void;
  readonly onBackToOverview: () => void;
  /** Pedido vindo da Central de Agentes: abrir esta aba com o terminal do Claude. */
  readonly focusRequest?: AgentFocusRequest | null;
  readonly onFocusHandled?: () => void;
  readonly onOpenAgent: (target: AgentTarget) => void;
}
