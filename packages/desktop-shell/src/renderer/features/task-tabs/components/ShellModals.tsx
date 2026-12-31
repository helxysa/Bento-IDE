import { useCoverView } from '../../../shared/ui';
import { type WorkspaceDto } from '@bento/core-domain';
import { UsageModal, type useBentoChatController } from '../../chat-ux';
import { ClaudeAccountsSettingsModal, type useClaudeAccountsController } from '../../claude-accounts';
import { DiffReviewModal, type useCodeReviewController } from '../../code-review';
import { SearchEverywhereModal, type useCommandPalette } from '../../command-palette';
import { DiagnosticsLogsModal } from '../../diagnostics';
import { ResourcesModal } from '../../resources';
import { ToolsSettingsModal } from '../../tools-settings';
import { type useShellOverlays } from '../hooks/useShellOverlays';
import { type useTaskTabsController } from '../hooks/useTaskTabsController';
import { DirtyWorktreeConfirmModal } from './DirtyWorktreeConfirmModal';
import { LeftoversModal } from './LeftoversModal';

export interface ShellModalsProps {
  readonly workspace: WorkspaceDto;
  readonly controller: ReturnType<typeof useTaskTabsController>;
  readonly overlays: ReturnType<typeof useShellOverlays>;
  readonly claudeAccounts: ReturnType<typeof useClaudeAccountsController>;
  readonly palette: ReturnType<typeof useCommandPalette>;
  readonly codeReview: ReturnType<typeof useCodeReviewController>;
  readonly bentoChat: ReturnType<typeof useBentoChatController>;
}

/** Aba que já está na pasta ganha o foco; sem aba, abre uma nova na worktree que já existe. */
function enterWorktree(controller: ReturnType<typeof useTaskTabsController>, directory: string): void {
  const existing = controller.tabs.find((tab) => tab.workspaceDirectory === directory);
  void (existing ? controller.switchTab(existing.id) : controller.openNewTab({ existingWorktreeDirectory: directory }));
}

/** Todos os modais que ficam por cima da IDE. */
export function ShellModals(props: ShellModalsProps) {
  const { workspace, controller, overlays, claudeAccounts, palette, codeReview, bentoChat } = props;
  const review = controller.leftoversReview;
  useCoverView(controller.dirtyTabPendingClose !== null || review !== null);
  return (
    <>
      {review ? (
        <LeftoversModal
          key={review.tab.id}
          title={review.tab.title}
          list={review.list}
          onConfirm={(checked) => void controller.confirmLeftovers(checked)}
          onCancel={controller.cancelLeftovers}
        />
      ) : null}
      <DirtyWorktreeConfirmModal
        tab={controller.dirtyTabPendingClose}
        onConfirm={() => void controller.confirmForceClose()}
        onCancel={controller.cancelForceClose}
      />
      <ClaudeAccountsSettingsModal
        open={overlays.accountsModalOpen}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
        controller={claudeAccounts}
        onClose={overlays.closeAccounts}
      />
      <SearchEverywhereModal palette={palette} />
      <DiffReviewModal
        controller={codeReview}
        onDispatchPromptToChat={(prompt) => bentoChat.dispatchPrompt(prompt)}
      />
      <ResourcesModal
        open={overlays.resourcesOpen}
        tabId={controller.activeTabId}
        onClose={overlays.closeResources}
        onEnterWorktree={(worktree) => enterWorktree(controller, worktree.directory)}
      />
      <ToolsSettingsModal open={overlays.toolsOpen} onClose={overlays.closeTools} />
      <DiagnosticsLogsModal open={overlays.diagnosticsOpen} onClose={overlays.closeDiagnostics} />
      <UsageModal state={bentoChat.usageModal} onClose={bentoChat.closeUsageModal} />
    </>
  );
}
