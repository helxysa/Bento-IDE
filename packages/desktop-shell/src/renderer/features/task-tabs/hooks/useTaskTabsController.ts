import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type ProjectDto, type TaskTabDto, type WorkspaceDto } from '@bento/core-domain';
import { type NewTabChoice } from '../../../../shared/contracts/task-tabs-ipc';
import { closeNoticeLater } from '../model/closeNoticeLater';
import { rememberProjectTabs } from '../model/projectTabsMemory';
import { useExternalTabChanges } from './useExternalTabChanges';
import { useProjectTabsBootstrap } from './useProjectTabsBootstrap';
import { useRenameTask } from './useRenameTask';
import { type LeftoversReview } from './useLeftoversReview';
import { useTabClosing } from './useTabClosing';
import { useTabShortcuts } from './useTabShortcuts';

export interface TaskTabsControllerState {
  readonly tabs: ReadonlyArray<TaskTabDto>;
  readonly activeTabId: string | null;
  /** Muda quando uma aba nasce, é renomeada ou termina de fechar. */
  readonly tabsKey: string;
  readonly activeTab: TaskTabDto | null;
  readonly activeFileName: string | null;
  readonly dirtyTabPendingClose: TaskTabDto | null;
  readonly loading: boolean;
  /** Abas pedidas no "+" que o main ainda está criando (worktree, tmux): a barra mostra na hora. */
  readonly creatingTabs: number;
  readonly error: string | null;
  readonly clearError: () => void;
  /** Motivo de a última aba pedida não ter aberto; some sozinho. */
  readonly openError: string | null;
  readonly clearOpenError: () => void;
  readonly openNewTab: (choice?: NewTabChoice) => Promise<void>;
  readonly switchTab: (tabId: string) => Promise<void>;
  readonly requestCloseTab: (tab: TaskTabDto) => Promise<void>;
  /** Só muda o nome mostrado: branch, pasta e sessão tmux continuam os mesmos. */
  readonly renameTab: (tabId: string, title: string) => Promise<void>;
  /** "Renomear tarefa": nome e branches juntos; devolve o erro (o form mostra) ou null. */
  readonly renameTask: (tabId: string, title: string) => Promise<string | null>;
  readonly confirmForceClose: () => Promise<void>;
  readonly cancelForceClose: () => void;
  readonly leftoversReview: LeftoversReview | null;
  readonly confirmLeftovers: (checked: ReadonlyArray<number>) => Promise<void>;
  readonly cancelLeftovers: () => void;
  readonly hideViews: () => Promise<void>;
  readonly setRightInset: (widthPx: number) => Promise<void>;
  readonly toggleTerminal: () => Promise<void>;
  /** Abre a aba "Navegador" no editor do Theia da aba ativa. */
  readonly openBrowser: () => Promise<void>;
}

export function useTaskTabsController(
  workspace: WorkspaceDto,
  project: ProjectDto
): TaskTabsControllerState {
  const [allTabs, setTabs] = useState<ReadonlyArray<TaskTabDto>>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creatingTabs, setCreatingTabs] = useState(0);
  const [openError, setOpenError] = useState<string | null>(null);
  const clearOpenError = useCallback(() => setOpenError(null), []);
  useEffect(() => closeNoticeLater(openError, clearOpenError), [openError, clearOpenError]);

  // A tela não remonta ao trocar de projeto: resposta do projeto que já saiu é descartada.
  const shownProject = useRef(project.id);
  shownProject.current = project.id;

  const openNewTab = useCallback(async (choice?: NewTabChoice) => {
    setError(null);
    setOpenError(null);
    setCreatingTabs((count) => count + 1);
    const response = await window.bentoApi.taskTabs
      .open({
        workspaceId: workspace.id,
        projectId: project.id,
        projectName: project.name,
        projectRootPath: project.path,
        ...choice,
        sharedPaths: project.sharedPaths
      })
      .finally(() => setCreatingTabs((count) => count - 1));
    if (!response.ok) {
      setOpenError(response.error.message);
      return;
    }
    if (response.data.activeTab.projectId !== shownProject.current) {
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
    if (response.data.activeTab.projectId !== shownProject.current) {
      return;
    }
    setTabs(response.data.tabs);
    setActiveTabId(response.data.activeTab.id);
  }, []);

  const loading = useProjectTabsBootstrap({ projectId: project.id, setTabs, setActiveTabId, setError, openNewTab, switchTab });
  useExternalTabChanges(project.id, setTabs);
  useEffect(() => rememberProjectTabs(allTabs, activeTabId), [allTabs, activeTabId]);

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

  const closing = useTabClosing({ setTabs, setActiveTabId, setError, shownProject });
  const { closingTabIds } = closing;
  const tabs = useMemo(() => allTabs.filter((tab) => !closingTabIds.has(tab.id)), [allTabs, closingTabIds]);
  useTabShortcuts(tabs, switchTab, openNewTab, toggleTerminal);

  const clearError = useCallback(() => setError(null), []);
  const renameTab = useCallback(async (tabId: string, title: string) => {
    const response = await window.bentoApi.taskTabs.rename(tabId, title);
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    setTabs((current) => current.map((tab) => (tab.id === tabId ? response.data : tab)));
  }, []);
  const renameTask = useRenameTask(project.id, setTabs);
  const hideViews = useCallback(async () => {
    await window.bentoApi.taskTabs.hideViews();
  }, []);
  const setRightInset = useCallback(async (widthPx: number) => {
    await window.bentoApi.taskTabs.setRightInset(widthPx);
  }, []);

  return {
    tabs,
    activeTabId,
    tabsKey: allTabs.map((tab) => `${tab.id}:${tab.title}`).join('|'),
    activeTab: tabs.find((tab) => tab.id === activeTabId) ?? null,
    activeFileName,
    dirtyTabPendingClose: closing.dirtyTabPendingClose,
    loading,
    creatingTabs,
    error,
    clearError,
    openError,
    clearOpenError,
    openNewTab,
    switchTab,
    requestCloseTab: closing.requestCloseTab,
    renameTab,
    renameTask,
    confirmForceClose: closing.confirmForceClose,
    cancelForceClose: closing.cancelForceClose,
    leftoversReview: closing.leftoversReview,
    confirmLeftovers: closing.confirmLeftovers,
    cancelLeftovers: closing.cancelLeftovers,
    hideViews,
    setRightInset,
    toggleTerminal,
    openBrowser
  };
}
