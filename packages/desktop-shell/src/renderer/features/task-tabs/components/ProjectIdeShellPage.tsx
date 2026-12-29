import { useCallback, useEffect, useMemo, useState } from 'react';
import { WindowNavbarControls, useCoverView } from '../../../shared/ui';
import {
  BentoChatDrawer,
  useBentoChatController,
  useDropClosedTabChats
} from '../../chat-ux';
import { useClaudeAccountsController } from '../../claude-accounts';
import { FilesChangedReviewCard, useCodeReviewController } from '../../code-review';
import { useCommandPalette } from '../../command-palette';
import { WorkspaceSidebar } from '../../agents';
import { buildIdePaletteActions } from '../hooks/buildIdePaletteActions';
import { useAgentsCenter } from '../hooks/useAgentFocus';
import { useShellOverlays } from '../hooks/useShellOverlays';
import { useClaudePanelLayout } from '../hooks/useClaudePanelLayout';
import { useIdeBoard } from '../hooks/useIdeBoard';
import { useTaskTabsController } from '../hooks/useTaskTabsController';
import { ChatDrawerSlot } from './ChatDrawerSlot';
import { IdeMainArea } from './IdeMainArea';
import { ShellModals } from './ShellModals';
import { ViewBackdrop } from './ViewBackdrop';
import { ClaudePanelActions } from './ClaudePanelActions';
import { RoundedTmuxTabBar } from './RoundedTmuxTabBar';
import { WorkspaceTopChrome } from './WorkspaceTopChrome';
import { type ProjectIdeShellPageProps } from './ProjectIdeShellPageProps';

export function ProjectIdeShellPage({
  workspace,
  project,
  onSelectProject,
  onBackToOverview,
  focusRequest,
  onFocusHandled,
  onOpenAgent
}: ProjectIdeShellPageProps) {
  const tabsController = useTaskTabsController(workspace, project);
  const board = useIdeBoard(tabsController);
  // Com o quadro aberto, fechar um modal não traz a view de volta; trocar de aba fecha o quadro.
  const controller = useMemo(() => ({ ...tabsController, switchTab: board.switchTab }), [tabsController, board.switchTab]);
  const claudeAccounts = useClaudeAccountsController(workspace.id);
  const [chatWidthPx, setChatWidthPx] = useState(420);
  const overlays = useShellOverlays();
  const { openAccounts, openDiagnostics } = overlays;
  const handleBack = useCallback(async (options?: { readonly create: boolean }) => {
    await controller.setRightInset(0);
    await controller.hideViews();
    onBackToOverview(options);
  }, [controller, onBackToOverview]);

  const codeReview = useCodeReviewController(controller.activeTab?.workspaceDirectory ?? null);

  const { openInEditor } = codeReview;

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
    focusRequest,
    onFocusHandled,
    onOpenAgent
  });
  useCoverView(bentoChat.usageModal.open);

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
    [workspace, project.name, controller, codeReview, bentoChat, handleBack, openAccounts, openDiagnostics, onSelectProject]
  );

  const palette = useCommandPalette(paletteActions);

  return (
    <div className="flex h-screen flex-col bg-[#181a1f] text-zinc-200">
      <div className="shrink-0">
        <WorkspaceTopChrome
          activeProject={project}
          workspaceColor={workspace.color}
          reminders={{ workspaceId: workspace.id, workspaceName: workspace.name, list: workspace.reminders, openBoard: () => void (board.open || board.toggle()) }}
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
          }}
          rightSlot={
            <div className="flex shrink-0 items-center gap-1.5">
              <WindowNavbarControls
                onOpenSearch={palette.openPalette}
                onOpenAccounts={() => void openAccounts()}
                onOpenDiagnostics={() => void openDiagnostics()}
                onOpenTools={() => void overlays.openTools()}
                showBackToOverview
                onBackToOverview={() => void handleBack()}
              />
            </div>
          }
        />
      </div>

      <div className="flex min-h-0 flex-1">
        <WorkspaceSidebar
          current={{ workspaceId: workspace.id, projectId: project.id, tabId: controller.activeTabId }}
          tabsKey={controller.tabsKey}
          onSelect={selectAgent}
          onNewWorkspace={() => void handleBack({ create: true })}
          onShowAll={() => void handleBack()}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <RoundedTmuxTabBar
            tabs={controller.tabs}
            activeTab={controller.activeTab}
            onSelectTab={(tabId) => void controller.switchTab(tabId)}
            onCloseTab={(tab) => void controller.requestCloseTab(tab)}
            onRenameTab={(tabId, title) => void controller.renameTab(tabId, title)}
            onRenameTask={controller.renameTask}
            onOpenNewTab={(choice) => void controller.openNewTab(choice)}
            newTabSource={{ workspaceId: workspace.id, project }}
            creatingTabs={controller.creatingTabs}
            reviewSlot={
              <div className="flex h-full shrink-0 items-stretch">
                <FilesChangedReviewCard
                  summary={codeReview.summary}
                  onOpenReview={() => void codeReview.openReview()}
                  onOpenFile={(path) => {
                    board.close();
                    openInEditor(path);
                  }}
                />
                <ClaudePanelActions
                  chat={bentoChat}
                  claudeCli={claudeCli}
                  onToggleTerminal={() => void controller.toggleTerminal()}
                  onOpenResources={() => void overlays.openResources()}
                  onOpenBrowser={() => void controller.openBrowser()}
                  board={{ open: board.open, onToggle: board.toggle }}
                  activeTabId={controller.activeTabId}
                />
              </div>
            }
          />

        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <ViewBackdrop hidden={board.open} tabId={controller.activeTabId} />
          <IdeMainArea
            workspace={workspace}
            boardOpen={board.open}
            onSelectAgent={onOpenAgent}
            error={controller.error}
            onClearError={controller.clearError}
            loading={controller.loading}
            hasTabs={controller.tabs.length > 0}
          />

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
        </div>
      </div>

      <ShellModals
        workspace={workspace}
        controller={controller}
        overlays={overlays}
        claudeAccounts={claudeAccounts}
        palette={palette}
        codeReview={codeReview}
        bentoChat={bentoChat}
      />
    </div>
  );
}
