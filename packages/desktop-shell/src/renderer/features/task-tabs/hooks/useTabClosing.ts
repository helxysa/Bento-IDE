import { useCallback, useState } from 'react';
import { type LeftoverChoice, type TaskTabDto } from '@bento/core-domain';
import { forgetProjectTabs } from '../model/projectTabsMemory';
import { CONFIRM_CLOSE_CODES } from '../model/tabShortcuts';
import { type LeftoversReviewState, useLeftoversReview } from './useLeftoversReview';

export interface TabClosingDeps {
  readonly setTabs: (tabs: ReadonlyArray<TaskTabDto>) => void;
  readonly setActiveTabId: (tabId: string | null) => void;
  readonly setError: (message: string | null) => void;
  /** Projeto na tela agora: a tela não remonta ao trocar de projeto. */
  readonly shownProject: { readonly current: string };
}

export interface TabClosingState extends LeftoversReviewState {
  /** Abas que somem da barra assim que se clica no X; voltam se o fechamento for barrado. */
  readonly closingTabIds: ReadonlySet<string>;
  readonly dirtyTabPendingClose: TaskTabDto | null;
  readonly confirmForceClose: () => Promise<void>;
  readonly cancelForceClose: () => void;
}

/** A escolha do que desligar atravessa a confirmação da worktree suja sem perguntar de novo. */
interface DirtyClose {
  readonly tab: TaskTabDto;
  readonly choice: LeftoverChoice | undefined;
}

export function useTabClosing({ setTabs, setActiveTabId, setError, shownProject }: TabClosingDeps): TabClosingState {
  const [closingTabIds, setClosingTabIds] = useState<ReadonlySet<string>>(() => new Set());
  const [dirty, setDirty] = useState<DirtyClose | null>(null);

  const markClosing = useCallback((tabId: string, closing: boolean) => {
    setClosingTabIds((current) => {
      const next = new Set(current);
      if (closing) {
        next.add(tabId);
      } else {
        next.delete(tabId);
      }
      return next;
    });
  }, []);

  const executeClose = useCallback(async (tab: TaskTabDto, force: boolean, choice?: LeftoverChoice) => {
    setError(null);
    markClosing(tab.id, true);
    const response = await window.bentoApi.taskTabs.close(tab.id, force, choice);
    markClosing(tab.id, false);
    if (!response.ok) {
      if (CONFIRM_CLOSE_CODES.has(response.error.code)) {
        setDirty({ tab, choice });
        return;
      }
      setError(response.error.message);
      return;
    }
    // Outro projeto na tela: as abas que sobraram não são dele; o guardado do antigo está velho.
    const elsewhere = tab.projectId !== shownProject.current;
    if (elsewhere || response.data.remainingTabs.length === 0) {
      forgetProjectTabs(tab.projectId);
    }
    if (elsewhere) {
      return;
    }
    setTabs(response.data.remainingTabs);
    setActiveTabId(response.data.nextActiveTabId);
  }, [markClosing, setTabs, setActiveTabId, setError, shownProject]);

  const close = useCallback((tab: TaskTabDto, choice?: LeftoverChoice) => executeClose(tab, false, choice), [executeClose]);
  const review = useLeftoversReview({ close, markClosing });

  const confirmForceClose = useCallback(async () => {
    if (!dirty) {
      return;
    }
    setDirty(null);
    await executeClose(dirty.tab, true, dirty.choice);
  }, [dirty, executeClose]);

  const cancelForceClose = useCallback(() => setDirty(null), []);

  return { ...review, closingTabIds, dirtyTabPendingClose: dirty?.tab ?? null, confirmForceClose, cancelForceClose };
}
