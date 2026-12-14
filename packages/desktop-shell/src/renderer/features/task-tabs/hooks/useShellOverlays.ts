import { useCallback, useEffect, useRef, useState } from 'react';

export interface ShellOverlaysController {
  readonly hideViews: () => Promise<void>;
  readonly switchTab: (tabId: string) => Promise<unknown>;
  readonly activeTabId: string | null;
}

/** Modais por cima do Theia: escondem a view enquanto abertos e a restauram ao fechar. */
export function useShellOverlays(controller: ShellOverlaysController) {
  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [viewSnapshot, setViewSnapshot] = useState<string | null>(null);
  const restoreTimerRef = useRef<number | null>(null);

  /** Tira foto da view do Theia antes de escondê-la, para o fundo não ficar vazio atrás dos menus. */
  const hideWithSnapshot = useCallback(async () => {
    const response = await window.bentoApi.taskTabs.captureView();
    if (response.ok && response.data) {
      setViewSnapshot(response.data);
    }
    await controller.hideViews();
  }, [controller]);

  const restoreActiveView = useCallback(() => {
    if (controller.activeTabId) {
      void controller.switchTab(controller.activeTabId).finally(() => setViewSnapshot(null));
    } else {
      setViewSnapshot(null);
    }
  }, [controller]);

  const openAccounts = useCallback(async () => {
    setAccountsModalOpen(true);
    await hideWithSnapshot();
  }, [hideWithSnapshot]);

  const closeAccounts = useCallback(() => {
    setAccountsModalOpen(false);
    restoreActiveView();
  }, [restoreActiveView]);

  const openDiagnostics = useCallback(async () => {
    setDiagnosticsOpen(true);
    await hideWithSnapshot();
  }, [hideWithSnapshot]);

  const closeDiagnostics = useCallback(() => {
    setDiagnosticsOpen(false);
    restoreActiveView();
  }, [restoreActiveView]);

  const openAgents = useCallback(async () => {
    setAgentsOpen(true);
    await hideWithSnapshot();
  }, [hideWithSnapshot]);

  const closeAgents = useCallback(() => {
    setAgentsOpen(false);
    restoreActiveView();
  }, [restoreActiveView]);

  const openTools = useCallback(async () => {
    setToolsOpen(true);
    await hideWithSnapshot();
  }, [hideWithSnapshot]);

  const closeTools = useCallback(() => {
    setToolsOpen(false);
    restoreActiveView();
  }, [restoreActiveView]);

  const openResources = useCallback(async () => {
    setResourcesOpen(true);
    await hideWithSnapshot();
  }, [hideWithSnapshot]);

  const closeResources = useCallback(() => {
    setResourcesOpen(false);
    restoreActiveView();
  }, [restoreActiveView]);

  /** Fecha sem restaurar a aba antiga: quem navega já ativa a aba de destino. */
  const dismissAgents = useCallback(() => setAgentsOpen(false), []);

  // Overlays que abrem em sequência (ex.: dropdown do review -> modal do review) não podem
  // disparar "restaurar" e "esconder" em corrida: a view do Theia reapareceria sobre o modal.
  const handleOverlayToggle = useCallback(
    (isOpen: boolean) => {
      if (restoreTimerRef.current !== null) {
        window.clearTimeout(restoreTimerRef.current);
        restoreTimerRef.current = null;
      }
      if (isOpen) {
        void hideWithSnapshot();
        return;
      }
      restoreTimerRef.current = window.setTimeout(() => {
        restoreTimerRef.current = null;
        if (!accountsModalOpen && !diagnosticsOpen && !agentsOpen && !toolsOpen && !resourcesOpen) {
          restoreActiveView();
        }
      }, 120);
    },
    [hideWithSnapshot, accountsModalOpen, diagnosticsOpen, agentsOpen, toolsOpen, resourcesOpen, restoreActiveView]
  );

  return {
    viewSnapshot,
    accountsModalOpen,
    diagnosticsOpen,
    openAccounts,
    closeAccounts,
    openDiagnostics,
    closeDiagnostics,
    agentsOpen,
    openAgents,
    closeAgents,
    dismissAgents,
    toolsOpen,
    openTools,
    closeTools,
    resourcesOpen,
    openResources,
    closeResources,
    handleOverlayToggle
  };
}

/** O modal de uso também fica por cima do Theia: esconde/restaura a view quando muda. */
export function useUsageOverlay(open: boolean, onToggle: (isOpen: boolean) => void): void {
  const previous = useRef(false);
  useEffect(() => {
    if (previous.current !== open) {
      previous.current = open;
      onToggle(open);
    }
  }, [open, onToggle]);
}
