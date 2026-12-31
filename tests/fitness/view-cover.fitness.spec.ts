import { describe, expect, it } from 'vitest';
import { productionSources } from './fitness-sources';

const RENDERER = 'packages/desktop-shell/src/renderer/';
const sources = productionSources().filter((file) => file.rel.startsWith(RENDERER) && !/\.spec\.tsx?$/.test(file.rel));
const where = (pattern: RegExp): string[] => sources.filter((file) => pattern.test(file.content)).map((file) => file.rel.slice(RENDERER.length));

describe('FF-83: a view do IDE é coberta num lugar só (R82)', () => {
  it('só o IdeViewCover cobre a view; ninguém a esconde ou mostra por conta própria', () => {
    expect(where(/setViewCovered\(/)).toEqual(['features/task-tabs/hooks/useIdeViewCover.ts']);
    expect(where(/taskTabs\.switch\(/).sort()).toEqual(['features/task-tabs/hooks/useTaskTabsController.ts']);
    expect(where(/taskTabs\.hideViews\(/)).toEqual(['features/task-tabs/hooks/useTaskTabsController.ts']);
  });

  it('todo modal de tela cheia da IDE é coberto por quem o abre', () => {
    // Modais novos entram aqui com o arquivo que chama useCoverView por eles (ou null fora da IDE).
    const coveredBy: Record<string, string | null> = {
      'features/chat-ux/components/UsageModal.tsx': 'features/task-tabs/components/ProjectIdeShellPage.tsx',
      'features/claude-accounts/components/ClaudeAccountsSettingsModal.tsx': 'features/task-tabs/hooks/useShellOverlays.ts',
      'features/claude-tools/components/ClaudeToolsPanel.tsx': 'features/claude-tools/components/ClaudeToolsButton.tsx',
      'features/code-review/components/DiffReviewModal.tsx': 'features/code-review/hooks/useCodeReviewController.ts',
      'features/command-palette/components/SearchEverywhereModal.tsx': 'features/command-palette/hooks/useCommandPalette.ts',
      'features/diagnostics/components/DiagnosticsLogsModal.tsx': 'features/task-tabs/hooks/useShellOverlays.ts',
      'features/project-skills/components/SkillsPanel.tsx': 'features/project-skills/hooks/useSkillsPopups.ts',
      'features/resources-panel/components/ServersPanel.tsx': 'features/resources-panel/hooks/usePanelWidth.ts',
      'features/resources/components/ResourceConfirmModal.tsx': 'features/task-tabs/hooks/useShellOverlays.ts',
      'features/resources/components/ResourcesModal.tsx': 'features/task-tabs/hooks/useShellOverlays.ts',
      'features/tools-settings/components/ToolsSettingsModal.tsx': 'features/task-tabs/hooks/useShellOverlays.ts',
      'features/workspaces/components/CreateWorkspaceModal.tsx': null,
      'features/workspaces/components/MainBranchesModal.tsx': null,
      'shared/ui/ConfirmDialog.tsx': 'features/task-tabs/components/ShellModals.tsx'
    };
    expect(where(/fixed inset-0/).sort()).toEqual(Object.keys(coveredBy).sort());
    const covering = where(/useCoverView\(/);
    for (const owner of Object.values(coveredBy)) {
      if (owner) {
        expect(covering).toContain(owner);
      }
    }
  });
});
