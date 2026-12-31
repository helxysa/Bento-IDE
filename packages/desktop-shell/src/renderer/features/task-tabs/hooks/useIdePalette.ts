import { useMemo } from 'react';
import { type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { type useBentoChatController } from '../../chat-ux';
import { type useCodeReviewController } from '../../code-review';
import { useCommandPalette } from '../../command-palette';
import { buildIdePaletteActions } from './buildIdePaletteActions';
import { type useTaskTabsController } from './useTaskTabsController';

export interface IdePaletteOptions {
  readonly workspace: WorkspaceDto;
  readonly projectName: string;
  readonly controller: Pick<ReturnType<typeof useTaskTabsController>, 'openNewTab'>;
  readonly codeReview: Pick<ReturnType<typeof useCodeReviewController>, 'openReview'>;
  readonly bentoChat: Pick<ReturnType<typeof useBentoChatController>, 'openChat'>;
  readonly handleBack: () => Promise<void>;
  readonly openAccounts: () => unknown;
  readonly openDiagnostics: () => unknown;
  readonly onSelectProject: (project: ProjectDto) => void;
}

/** A paleta de comandos da tela do projeto. */
export function useIdePalette(options: IdePaletteOptions) {
  const { workspace, projectName, controller, codeReview, bentoChat, handleBack, openAccounts, openDiagnostics, onSelectProject } = options;
  const actions = useMemo(
    () =>
      buildIdePaletteActions({
        workspace,
        projectName,
        onOpenAccounts: () => void openAccounts(),
        onOpenNewTab: () => void controller.openNewTab(),
        onOpenChat: () => bentoChat.openChat(),
        onOpenReview: () => void codeReview.openReview(),
        onOpenDiagnostics: () => void openDiagnostics(),
        onBackToOverview: () => void handleBack(),
        onSelectProject
      }),
    [workspace, projectName, controller, codeReview, bentoChat, handleBack, openAccounts, openDiagnostics, onSelectProject]
  );
  return useCommandPalette(actions);
}
