import { useCallback, useEffect } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type AgentTarget } from '../../agents';

const GIVE_UP_MS = 5000;
const NOOP = (): void => undefined;

export interface AgentFocusRequest {
  readonly tabId: string;
  readonly nonce: number;
}

export interface AgentFocusOptions {
  readonly request: AgentFocusRequest | null | undefined;
  readonly tabs: ReadonlyArray<TaskTabDto>;
  readonly loading: boolean;
  readonly switchTab: (tabId: string) => Promise<void>;
  readonly showClaudeCli: (tabId: string) => void;
  readonly onHandled: () => void;
}

/**
 * Vindo da Central de Agentes: depois que as abas do projeto carregam, ativa a aba do agente e
 * mostra o terminal do Claude dela. Se a aba não existe mais, só encerra o pedido.
 */
export function useAgentFocus({ request, tabs, loading, switchTab, showClaudeCli, onHandled }: AgentFocusOptions): void {
  useEffect(() => {
    if (!request || loading) {
      return undefined;
    }
    if (tabs.some((tab) => tab.id === request.tabId)) {
      void switchTab(request.tabId).then(() => showClaudeCli(request.tabId));
      onHandled();
      return undefined;
    }
    // As abas podem ainda ser as do projeto anterior; se a aba não aparecer, desiste.
    const giveUp = window.setTimeout(onHandled, GIVE_UP_MS);
    return () => window.clearTimeout(giveUp);
    // O pedido vale uma vez (nonce); os callbacks mudam a cada render e não devem repeti-lo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.nonce, loading, tabs]);
}

export interface AgentSelectionOptions {
  readonly projectId: string;
  readonly dismiss: () => void;
  readonly switchTab: (tabId: string) => Promise<void>;
  readonly showClaudeCli: (tabId: string) => void;
  readonly onOpenAgent: (target: AgentTarget) => void;
}

/** Clique num agente: no mesmo projeto, troca de aba aqui; em outro, pede ao App para abri-lo. */
export function useAgentSelection(options: AgentSelectionOptions) {
  const { projectId, dismiss, switchTab, showClaudeCli, onOpenAgent } = options;
  return useCallback(
    (target: AgentTarget) => {
      dismiss();
      if (target.projectId === projectId) {
        // Já está no projeto: com aba, troca para ela; sem aba, só fecha a Central.
        if (target.tabId) {
          const { tabId } = target;
          void switchTab(tabId).then(() => showClaudeCli(tabId));
        }
        return;
      }
      onOpenAgent(target);
    },
    [projectId, dismiss, switchTab, showClaudeCli, onOpenAgent]
  );
}

export interface AgentsCenterWiring {
  readonly projectId: string;
  readonly controller: {
    readonly tabs: ReadonlyArray<TaskTabDto>;
    readonly loading: boolean;
    readonly switchTab: (tabId: string) => Promise<void>;
  };
  readonly setTerminalMode: (value: boolean, tabId?: string) => void;
  readonly dismiss: () => void;
  readonly focusRequest: AgentFocusRequest | null | undefined;
  readonly onFocusHandled: (() => void) | undefined;
  readonly onOpenAgent: AgentSelectionOptions['onOpenAgent'];
}

/** Liga a Central de Agentes ao shell: foco vindo de fora e clique nos nós. */
export function useAgentsCenter(wiring: AgentsCenterWiring) {
  const { setTerminalMode, controller } = wiring;
  const showClaudeCli = useCallback((tabId: string) => setTerminalMode(true, tabId), [setTerminalMode]);
  useAgentFocus({
    request: wiring.focusRequest,
    tabs: controller.tabs,
    loading: controller.loading,
    switchTab: controller.switchTab,
    showClaudeCli,
    onHandled: wiring.onFocusHandled ?? NOOP
  });
  return useAgentSelection({
    projectId: wiring.projectId,
    dismiss: wiring.dismiss,
    switchTab: controller.switchTab,
    showClaudeCli,
    onOpenAgent: wiring.onOpenAgent
  });
}
