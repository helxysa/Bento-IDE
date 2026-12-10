import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { type ExecutablePaletteAction } from '../../command-palette';

export interface IdePaletteActionHandlers {
  readonly workspace: WorkspaceDto;
  readonly projectName: string;
  readonly onOpenAccounts: () => void;
  readonly onOpenNewTab: () => void;
  readonly onOpenChat: () => void;
  readonly onOpenReview: () => void;
  readonly onOpenDiagnostics: () => void;
  readonly onBackToOverview: () => void;
  readonly onSelectProject: (project: ProjectDto) => void;
}

export function buildIdePaletteActions(
  handlers: IdePaletteActionHandlers
): ReadonlyArray<ExecutablePaletteAction> {
  const projectActions: ExecutablePaletteAction[] = handlers.workspace.projects.map((item) => ({
    id: `switch-project-${item.id}`,
    title: item.name,
    subtitle: `${handlers.workspace.name} • ${item.path}`,
    category: 'Projetos',
    keywords: ['projeto', 'pasta', handlers.workspace.name, item.name],
    onExecute: () => handlers.onSelectProject(item)
  }));

  return [
    {
      id: 'open-claude-accounts',
      title: 'Contas Claude Code',
      subtitle: 'Gerenciar perfis OAuth (CLAUDE_CONFIG_DIR) e API Tokens',
      category: 'Contas',
      keywords: ['claude', 'conta', 'contas', 'oauth', 'token', 'api', 'config', 'keyring'],
      shortcut: 'Ctrl+,',
      onExecute: handlers.onOpenAccounts
    },
    {
      id: 'new-task-tab',
      title: 'Nova Aba (tmux / worktree)',
      subtitle: `Abrir nova aba isolada em ${handlers.projectName}`,
      category: 'Ações',
      keywords: ['aba', 'tab', 'nova', 'tmux', 'worktree'],
      shortcut: 'Ctrl+B C',
      onExecute: handlers.onOpenNewTab
    },
    {
      id: 'open-bento-chat',
      title: 'Abrir Bento Chat (Turn Dots & Multimodal)',
      subtitle: 'Conversar com o Claude usando Turn Dots, Ctrl+V e @contexto',
      category: 'Ações',
      keywords: ['chat', 'claude', 'conversa', 'turn', 'compact', 'imagem'],
      onExecute: handlers.onOpenChat
    },
    {
      id: 'open-code-review',
      title: 'Revisar alterações (Code Review)',
      subtitle: 'Abrir Diff visual com controles Accept / Reject',
      category: 'Ações',
      keywords: ['review', 'diff', 'accept', 'reject', 'alteracoes', 'git'],
      onExecute: handlers.onOpenReview
    },
    {
      id: 'open-diagnostics-logs',
      title: 'Logs e Diagnóstico',
      subtitle: 'Inspecionar erros capturados, chamadas do Claude e eventos do sistema',
      category: 'Ações',
      keywords: ['log', 'logs', 'erro', 'erros', 'diagnostico', 'debug', 'claude'],
      onExecute: handlers.onOpenDiagnostics
    },
    {
      id: 'back-to-overview',
      title: 'Ir para Workspaces Overview',
      subtitle: 'Voltar para a lista de workspaces e projetos',
      category: 'Navegação',
      keywords: ['workspaces', 'overview', 'inicio', 'voltar'],
      onExecute: handlers.onBackToOverview
    },
    ...projectActions
  ];
}
