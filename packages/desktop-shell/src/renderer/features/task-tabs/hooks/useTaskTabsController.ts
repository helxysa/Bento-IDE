import { useCallback, useEffect, useRef, useState } from 'react';
import { type ProjectDto, type TaskTabDto, type WorkspaceDto } from '@bento/core-domain';
import { type NewTabChoice } from '../../../../shared/contracts/task-tabs-ipc';

/** Fechar apagaria trabalho (alteração não commitada ou commit só na `bento/...`): pede confirmação. */
const CONFIRM_CLOSE_CODES = new Set(['DIRTY_WORKTREE_ON_CLOSE', 'UNSHARED_COMMITS_ON_CLOSE']);

export interface TaskTabsControllerState {
  readonly tabs: ReadonlyArray<TaskTabDto>;
  readonly activeTabId: string | null;
  readonly activeTab: TaskTabDto | null;
  readonly activeFileName: string | null;
  readonly dirtyTabPendingClose: TaskTabDto | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly clearError: () => void;
  readonly openNewTab: (choice?: NewTabChoice) => Promise<void>;
  readonly switchTab: (tabId: string) => Promise<void>;
  readonly requestCloseTab: (tab: TaskTabDto) => Promise<void>;
  readonly confirmForceClose: () => Promise<void>;
  readonly cancelForceClose: () => void;
  readonly hideViews: () => Promise<void>;
  readonly setRightInset: (widthPx: number) => Promise<void>;
  readonly toggleTerminal: () => Promise<void>;
  /** Abre a aba "Navegador" no editor do Theia da aba ativa. */
  readonly openBrowser: () => Promise<void>;
}

function findTabByDigitKey(
  key: string,
  tabs: ReadonlyArray<TaskTabDto>
): TaskTabDto | undefined {
  const digit = Number.parseInt(key, 10);
  if (Number.isNaN(digit) || digit < 1 || digit > 9) {
    return undefined;
  }
  return tabs[digit - 1];
}

function isTerminalToggleKey(event: KeyboardEvent): boolean {
  return (
    event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    event.key.toLowerCase() === 'j'
  );
}

export function useTaskTabsController(
  workspace: WorkspaceDto,
  project: ProjectDto
): TaskTabsControllerState {
  const [tabs, setTabs] = useState<ReadonlyArray<TaskTabDto>>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [dirtyTabPendingClose, setDirtyTabPendingClose] = useState<TaskTabDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const tmuxPrefixActive = useRef<boolean>(false);

  const openNewTab = useCallback(async (choice?: NewTabChoice) => {
    setError(null);
    const response = await window.bentoApi.taskTabs.open({
      workspaceId: workspace.id,
      projectId: project.id,
      projectName: project.name,
      projectRootPath: project.path,
      ...choice,
      sharedPaths: project.sharedPaths
    });
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setTabs(response.data.tabs);
    setActiveTabId(response.data.activeTab.id);
  }, [workspace.id, project.id, project.name, project.path, project.sharedPaths]);

  const switchTab = useCallback(async (tabId: string) => {
    setError(null);
    const response = await window.bentoApi.taskTabs.switch(tabId);
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setTabs(response.data.tabs);
    setActiveTabId(response.data.activeTab.id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bootstrapProjectTabs = async () => {
      setLoading(true);
      setError(null);
      const listResponse = await window.bentoApi.taskTabs.list(project.id);
      if (cancelled) {
        return;
      }
      if (!listResponse.ok) {
        setError(listResponse.error.message);
        setLoading(false);
        return;
      }
      if (listResponse.data.length === 0) {
        await openNewTab();
        if (!cancelled) {
          setLoading(false);
        }
        return;
      }

      setTabs(listResponse.data);
      const preferred =
        listResponse.data.find((tab) => tab.status === 'active') ?? listResponse.data[0];
      if (preferred) {
        await switchTab(preferred.id);
      }
      if (!cancelled) {
        setLoading(false);
      }
    };

    void bootstrapProjectTabs();
    return () => {
      cancelled = true;
    };
  }, [project.id, openNewTab, switchTab]);

  useEffect(() => {
    setActiveFileName(null);
    return window.bentoApi.taskTabs.onActiveFileChanged((fileName) => {
      setActiveFileName(fileName);
    });
  }, [project.id]);

  const toggleTerminal = useCallback(async () => {
    await window.bentoApi.taskTabs.toggleTerminal();
  }, []);
  const openBrowser = useCallback(async () => {
    await window.bentoApi.taskTabs.openBrowser();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTerminalToggleKey(event)) {
        event.preventDefault();
        void toggleTerminal();
        return;
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        tmuxPrefixActive.current = true;
        return;
      }
      if (tmuxPrefixActive.current) {
        tmuxPrefixActive.current = false;
        if (event.key.toLowerCase() === 'c') {
          void openNewTab();
          return;
        }
        const target = findTabByDigitKey(event.key, tabs);
        if (target) {
          void switchTab(target.id);
        }
        return;
      }
      if (!event.altKey) {
        return;
      }
      const target = findTabByDigitKey(event.key, tabs);
      if (target) {
        event.preventDefault();
        void switchTab(target.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tabs, openNewTab, switchTab, toggleTerminal]);

  const executeClose = useCallback(async (tab: TaskTabDto, force: boolean) => {
    setError(null);
    const response = await window.bentoApi.taskTabs.close(tab.id, force);
    if (!response.ok) {
      if (CONFIRM_CLOSE_CODES.has(response.error.code)) {
        await window.bentoApi.taskTabs.hideViews();
        setDirtyTabPendingClose(tab);
        return;
      }
      setError(response.error.message);
      return;
    }
    setTabs(response.data.remainingTabs);
    setActiveTabId(response.data.nextActiveTabId);
  }, []);

  const requestCloseTab = useCallback(
    async (tab: TaskTabDto) => {
      await executeClose(tab, false);
    },
    [executeClose]
  );

  const confirmForceClose = useCallback(async () => {
    if (!dirtyTabPendingClose) {
      return;
    }
    const target = dirtyTabPendingClose;
    setDirtyTabPendingClose(null);
    await executeClose(target, true);
  }, [dirtyTabPendingClose, executeClose]);

  const cancelForceClose = useCallback(() => {
    setDirtyTabPendingClose(null);
    if (activeTabId) {
      void window.bentoApi.taskTabs.switch(activeTabId);
    }
  }, [activeTabId]);
  const clearError = useCallback(() => setError(null), []);
  const hideViews = useCallback(async () => {
    await window.bentoApi.taskTabs.hideViews();
  }, []);
  const setRightInset = useCallback(async (widthPx: number) => {
    await window.bentoApi.taskTabs.setRightInset(widthPx);
  }, []);

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? null;

  return {
    tabs,
    activeTabId,
    activeTab,
    activeFileName,
    dirtyTabPendingClose,
    loading,
    error,
    clearError,
    openNewTab,
    switchTab,
    requestCloseTab,
    confirmForceClose,
    cancelForceClose,
    hideViews,
    setRightInset,
    toggleTerminal,
    openBrowser
  };
}
