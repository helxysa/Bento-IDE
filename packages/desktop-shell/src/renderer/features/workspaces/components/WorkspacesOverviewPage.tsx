import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import {
  ConfirmDialog,
  IconCloseButton,
  PillButton,
  WindowNavbarControls
} from '../../../shared/ui';
import { AgentsCenterModal, type AgentTarget } from '../../agents';
import { ToolsSettingsModal } from '../../tools-settings';
import { AppUpdateNotice } from '../../app-release';
import {
  ClaudeAccountsSettingsModal,
  useClaudeAccountsController
} from '../../claude-accounts';
import {
  type ExecutablePaletteAction,
  SearchEverywhereModal,
  useCommandPalette
} from '../../command-palette';
import { useWorkspacesController } from '../hooks/useWorkspacesController';
import { CreateWorkspaceModal } from './CreateWorkspaceModal';
import {
  EmptyWorkspacesState,
  getDeletionCopy,
  type PendingDeletion
} from './WorkspacesOverviewParts';
import { MainBranchesModal, type MainBranchesTarget } from './MainBranchesModal';
import { WorkspaceGrid } from './WorkspaceGrid';

export interface WorkspacesOverviewPageProps {
  readonly onOpenProject?: (workspace: WorkspaceDto, project: ProjectDto) => void;
  readonly onOpenDiagnostics?: () => void;
  readonly onOpenAgent: (target: AgentTarget) => void;
}

export function WorkspacesOverviewPage({
  onOpenProject,
  onOpenDiagnostics,
  onOpenAgent
}: WorkspacesOverviewPageProps) {
  const controller = useWorkspacesController();
  const claudeAccounts = useClaudeAccountsController();
  const [createOpen, setCreateOpen] = useState(false);
  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [branchesTarget, setBranchesTarget] = useState<MainBranchesTarget | null>(null);
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);

  const paletteActions = useMemo<ReadonlyArray<ExecutablePaletteAction>>(() => {
    const projectActions: ExecutablePaletteAction[] = controller.workspaces.flatMap((workspace) =>
      workspace.projects.map((project) => ({
        id: `open-project-${project.id}`,
        title: project.name,
        subtitle: `${workspace.name} • ${project.path}`,
        category: 'Projetos' as const,
        keywords: ['projeto', 'abrir', 'ide', workspace.name, project.name],
        onExecute: () => onOpenProject?.(workspace, project)
      }))
    );

    return [
      {
        id: 'open-claude-accounts',
        title: 'Contas Claude Code',
        subtitle: 'Gerenciar perfis OAuth (CLAUDE_CONFIG_DIR) e API Tokens',
        category: 'Contas',
        keywords: ['claude', 'conta', 'contas', 'oauth', 'token', 'api', 'config', 'keyring'],
        shortcut: 'Ctrl+,',
        onExecute: () => setAccountsModalOpen(true)
      },
      {
        id: 'new-workspace',
        title: 'Nova Workspace',
        subtitle: 'Criar uma nova workspace informando apenas o nome',
        category: 'Workspaces',
        keywords: ['workspace', 'nova', 'criar', 'adicionar'],
        onExecute: () => setCreateOpen(true)
      },
      ...projectActions
    ];
  }, [controller.workspaces, onOpenProject]);

  const palette = useCommandPalette(paletteActions);

  const handleConfirmDeletion = async () => {
    if (!pendingDeletion) {
      return;
    }
    const target = pendingDeletion;
    setPendingDeletion(null);
    if (target.kind === 'workspace') {
      await controller.deleteWorkspace(target.workspace.id);
      return;
    }
    await controller.removeProject(target.workspace.id, target.project.id);
  };

  const deletionCopy = getDeletionCopy(pendingDeletion);

  return (
    <div className="min-h-screen bg-[#181a1f] bg-[radial-gradient(ellipse_at_top,_rgba(255,255,255,0.035),_transparent_55%)] text-zinc-200">
      <nav className="bento-drag sticky top-0 z-30 flex h-9 items-center justify-between border-b border-white/[0.06] bg-[#1a1c22]/90 px-3 backdrop-blur-md">
        <span className="text-[11px] font-medium tracking-wider text-zinc-400">Bento IDE</span>
        <div className="ml-auto mr-2 flex">
          <AppUpdateNotice tabId={null} />
        </div>
        <WindowNavbarControls
          onOpenSearch={palette.openPalette}
          onOpenAccounts={() => setAccountsModalOpen(true)}
          onOpenAgents={() => setAgentsOpen(true)}
          onOpenTools={() => setToolsOpen(true)}
          {...(onOpenDiagnostics ? { onOpenDiagnostics } : {})}
        />
      </nav>

      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-6 py-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Workspaces</h1>
            <p className="mt-0.5 text-xs text-zinc-500">
              Clique em qualquer projeto para abrir diretamente a IDE.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={palette.openPalette}
              className="hidden cursor-pointer items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs text-zinc-400 hover:border-white/[0.14] hover:text-zinc-200 sm:inline-flex"
            >
              <Search size={13} strokeWidth={1.6} />
              <span>Buscar...</span>
              <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-500">
                Ctrl+K
              </kbd>
            </button>
            <PillButton
              disabled={controller.loading}
              onClick={() => setCreateOpen(true)}
              data-testid="new-workspace-button"
            >
              <Plus size={14} strokeWidth={1.8} />
              <span>Nova Workspace</span>
            </PillButton>
          </div>
        </header>

        {controller.error ? (
          <div
            role="alert"
            data-testid="workspaces-error-banner"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
          >
            <span>{controller.error}</span>
            <IconCloseButton label="Fechar aviso" size="sm" onClick={controller.clearError} />
          </div>
        ) : null}

        {controller.loading ? (
          <p className="py-12 text-center text-xs text-zinc-500">Carregando workspaces...</p>
        ) : controller.workspaces.length === 0 ? (
          <EmptyWorkspacesState onCreateClick={() => setCreateOpen(true)} />
        ) : (
          <WorkspaceGrid
            controller={controller}
            onOpenProject={onOpenProject}
            onConfigureBranches={setBranchesTarget}
            onRequestDeletion={setPendingDeletion}
          />
        )}
      </div>

      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={controller.createWorkspace}
      />

      <ClaudeAccountsSettingsModal
        open={accountsModalOpen}
        controller={claudeAccounts}
        onClose={() => setAccountsModalOpen(false)}
      />

      <AgentsCenterModal
        open={agentsOpen}
        onClose={() => setAgentsOpen(false)}
        onSelect={(target) => {
          setAgentsOpen(false);
          onOpenAgent(target);
        }}
      />

      <ToolsSettingsModal open={toolsOpen} onClose={() => setToolsOpen(false)} />

      <MainBranchesModal
        target={branchesTarget}
        onSaved={controller.applyWorkspace}
        onClose={() => setBranchesTarget(null)}
      />

      <SearchEverywhereModal palette={palette} />

      <ConfirmDialog
        open={pendingDeletion !== null}
        title={deletionCopy.title}
        description={deletionCopy.description}
        confirmLabel={deletionCopy.confirmLabel}
        onConfirm={() => void handleConfirmDeletion()}
        onCancel={() => setPendingDeletion(null)}
      />
    </div>
  );
}
