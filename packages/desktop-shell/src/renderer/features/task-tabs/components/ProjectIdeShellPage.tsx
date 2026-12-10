import { useCallback, useEffect, useMemo, useState } from 'react';
import { type AgentTarget } from '../../agents';
import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { IconCloseButton, WindowNavbarControls } from '../../../shared/ui';
import {
  BentoChatDrawer,
  useBentoChatController,
  useDropClosedTabChats
} from '../../chat-ux';
import { useClaudeAccountsController } from '../../claude-accounts';
import {
  FilesChangedReviewCard,
  useCodeReviewController
} from '../../code-review';
import { useCommandPalette } from '../../command-palette';
import { buildIdePaletteActions } from '../hooks/buildIdePaletteActions';
import { type AgentFocusRequest, useAgentsCenter } from '../hooks/useAgentFocus';
import { useShellOverlays, useUsageOverlay } from '../hooks/useShellOverlays';
import { useClaudePanelLayout } from '../hooks/useClaudePanelLayout';
import { useTaskTabsController } from '../hooks/useTaskTabsController';
import { ChatDrawerSlot } from './ChatDrawerSlot';
import { ShellModals } from './ShellModals';
import { ViewBackdrop } from './ViewBackdrop';
import { ClaudePanelActions } from './ClaudePanelActions';
import { RoundedTmuxTabBar } from './RoundedTmuxTabBar';
import { WorkspaceTopChrome } from './WorkspaceTopChrome';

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

export function ProjectIdeShellPage({
  workspace,
  project,
  onSelectProject,
  onBackToOverview,
  focusRequest,
  onFocusHandled,
  onOpenAgent
}: ProjectIdeShellPageProps) {
  const controller = useTaskTabsController(workspace, project);
  const claudeAccounts = useClaudeAccountsController(workspace.id);
  const [chatWidthPx, setChatWidthPx] = useState(420);
  const overlays = useShellOverlays(controller);
  const { openAccounts, openDiagnostics } = overlays;
  const handleBack = useCallback(async () => {
    await controller.setRightInset(0);
    await controller.hideViews();
    onBackToOverview();
  }, [controller, onBackToOverview]);
  const { handleOverlayToggle } = overlays;

  const codeReview = useCodeReviewController(
    controller.activeTab?.workspaceDirectory ?? null,
    handleOverlayToggle
  );

  const { activeTabId, switchTab } = controller;
  const { openInEditor } = codeReview;
  // A lista do chip esconde a view do Theia; ela precisa estar de volta para receber o arquivo.
  const openFileInCode = useCallback(
    async (path: string) => {
      if (activeTabId) {
        await switchTab(activeTabId);
      }
      openInEditor(path);
    },
    [activeTabId, switchTab, openInEditor]
  );

  const bentoChat = useBentoChatController({
    activeAccountId: claudeAccounts.activeAccountId,
    activeModel: claudeAccounts.activeModel,
    workspaceDirectory: controller.activeTab?.workspaceDirectory ?? null,
    sessionKey: controller.activeTabId,
    onTurnCompleted: () => void codeReview.refresh()
  });

  const tabIds = useMemo(() => controller.tabs.map((tab) => tab.id), [controller.tabs]);
  useDropClosedTabChats(tabIds);

  const { setRightInset } = controller;
  const claudeCli = useClaudePanelLayout({
    activeTab: controller.activeTab,
    chatOpen: bentoChat.open,
    widthPx: chatWidthPx,
    setRightInset,
    accounts: claudeAccounts.accounts,
    activeAccountId: claudeAccounts.activeAccountId
  });
  const selectAgent = useAgentsCenter({
    projectId: project.id,
    controller,
    setTerminalMode: claudeCli.setTerminalMode,
    dismiss: overlays.dismissAgents,
    focusRequest,
    onFocusHandled,
    onOpenAgent
  });
  useUsageOverlay(bentoChat.usageModal.open, handleOverlayToggle);

  useEffect(() => () => void setRightInset(0), [setRightInset]);

  const paletteActions = useMemo(
    () =>
      buildIdePaletteActions({
        workspace,
        projectName: project.name,
        onOpenAccounts: () => void openAccounts(),
        onOpenNewTab: () => void controller.openNewTab(),
        onOpenChat: () => bentoChat.openChat(),
        onOpenReview: () => void codeReview.openReview(),
        onOpenDiagnostics: () => void openDiagnostics(),
        onBackToOverview: () => void handleBack(),
        onSelectProject
      }),
    [
      workspace,
      project.name,
      controller,
      codeReview,
      bentoChat,
      handleBack,
      openAccounts,
      openDiagnostics,
      onSelectProject
    ]
  );

  const palette = useCommandPalette(paletteActions, handleOverlayToggle);

  return (
    <div className="flex h-screen flex-col bg-[#181a1f] text-zinc-200">
      <div className="shrink-0">
        <WorkspaceTopChrome
          activeProject={project}
          activeFileName={controller.activeFileName}
          onBackToOverview={() => void handleBack()}
          menuActions={{
            onNewTab: () => void controller.openNewTab(),
            onToggleTerminal: () => void controller.toggleTerminal(),
            onBackToOverview: () => void handleBack(),
            onOpenSearch: palette.openPalette,
            onToggleChat: () => (bentoChat.open ? bentoChat.closeChat() : bentoChat.openChat()),
            onOpenReview: () => void codeReview.openReview(),
            onOpenAccounts: () => void openAccounts(),
            onOpenDiagnostics: () => void openDiagnostics(),
            onMenuOpenChange: handleOverlayToggle
          }}
          rightSlot={
            <div className="flex shrink-0 items-center gap-1.5">
              <WindowNavbarControls
                onOpenSearch={palette.openPalette}
                onOpenAccounts={() => void openAccounts()}
                onOpenDiagnostics={() => void openDiagnostics()}
                onOpenAgents={() => void overlays.openAgents()}
                onOpenTools={() => void overlays.openTools()}
                onMenuOpenChange={handleOverlayToggle}
                showBackToOverview
                onBackToOverview={() => void handleBack()}
              />
            </div>
          }
        />
        <RoundedTmuxTabBar
          tabs={controller.tabs}
          activeTab={controller.activeTab}
          onSelectTab={(tabId) => void controller.switchTab(tabId)}
          onCloseTab={(tab) => void controller.requestCloseTab(tab)}
          onOpenNewTab={(baseBranch) => void controller.openNewTab(baseBranch)}
          mainBranches={project.mainBranches}
          onMenuOpenChange={handleOverlayToggle}
          reviewSlot={
            <div className="flex shrink-0 items-center gap-1.5">
              <FilesChangedReviewCard
                summary={codeReview.summary}
                onOpenReview={() => void codeReview.openReview()}
                onOpenFile={(path) => void openFileInCode(path)}
                onDropdownToggle={handleOverlayToggle}
              />
              <ClaudePanelActions
                chat={bentoChat}
                claudeCli={claudeCli}
                onToggleTerminal={() => void controller.toggleTerminal()}
                onOpenAgents={() => void overlays.openAgents()}
                onOpenBrowser={() => void controller.openBrowser()}
                activeTabId={controller.activeTabId}
              />
            </div>
          }
        />
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <ViewBackdrop src={overlays.viewSnapshot} />
        <main className="relative flex min-w-0 flex-1 items-center justify-center p-6">
          {controller.error ? (
            <div
              role="alert"
              data-testid="task-tabs-error-banner"
              className="flex max-w-lg items-center gap-3 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300"
            >
              <span>{controller.error}</span>
              <IconCloseButton label="Fechar aviso" size="sm" onClick={controller.clearError} />
            </div>
          ) : controller.loading ? (
            <p className="text-xs text-zinc-500">Iniciando sessão da IDE e tmux...</p>
          ) : controller.tabs.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Nenhuma aba aberta neste projeto. Clique em &ldquo;+&rdquo; para abrir uma nova aba.
            </p>
          ) : null}
        </main>

        <ChatDrawerSlot hidden={claudeCli.chatSlotHidden}>
          <BentoChatDrawer
            controller={bentoChat}
            suggestedFiles={(codeReview.summary?.files ?? []).map((file) => file.relativePath)}
            availableModels={claudeAccounts.availableModels}
            activeModel={claudeAccounts.activeModel}
            onSelectModel={(model) => void claudeAccounts.selectActiveModel(model)}
            widthPx={chatWidthPx}
            onResizeWidth={setChatWidthPx}
          />
        </ChatDrawerSlot>
      </div>

      <ShellModals
        workspace={workspace}
        controller={controller}
        overlays={overlays}
        claudeAccounts={claudeAccounts}
        palette={palette}
        codeReview={codeReview}
        bentoChat={bentoChat}
        onSelectAgent={selectAgent}
      />
    </div>
  );
}
