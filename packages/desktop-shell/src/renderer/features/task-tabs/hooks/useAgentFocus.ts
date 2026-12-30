import { useCallback, useEffect } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type AgentTarget } from '../../agents';

const GIVE_UP_MS = 5000;
const NOOP = (): void => undefined;

export interface AgentFocusRequest {
  readonly tabId: string;
  readonly nonce: number;
  /** `false` = só ativar a aba, sem ligar o CLI (lateral). */
  readonly showCli?: boolean;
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
 * Vindo da lateral ou do Quadro: depois que as abas do projeto carregam, ativa a aba do agente e
 * mostra o terminal do Claude dela. Se a aba não existe mais, só encerra o pedido.
 */
export function useAgentFocus({ request, tabs, loading, switchTab, showClaudeCli, onHandled }: AgentFocusOptions): void {
  useEffect(() => {
    if (!request || loading) {
      return undefined;
    }
    if (tabs.some((tab) => tab.id === request.tabId)) {
      void switchTab(request.tabId).then(() => (request.showCli === false ? undefined : showClaudeCli(request.tabId)));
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
  readonly switchTab: (tabId: string) => Promise<void>;
  readonly showClaudeCli: (tabId: string) => void;
  readonly onOpenAgent: (target: AgentTarget) => void;
}

/** Clique num agente: no mesmo projeto, troca de aba aqui; em outro, pede ao App para abri-lo. */
export function selectAgentTarget(options: AgentSelectionOptions, target: AgentTarget): void {
  const { projectId, switchTab, showClaudeCli, onOpenAgent } = options;
  if (target.projectId !== projectId) {
    onOpenAgent(target);
    return;
  }
  // Já está no projeto: com aba, troca para ela; sem aba, nada a fazer.
  const { tabId, showCli } = target;
  if (tabId) {
    void switchTab(tabId).then(() => (showCli === false ? undefined : showClaudeCli(tabId)));
  }
}

export function useAgentSelection(options: AgentSelectionOptions) {
  const { projectId, switchTab, showClaudeCli, onOpenAgent } = options;
  return useCallback(
    (target: AgentTarget) => selectAgentTarget({ projectId, switchTab, showClaudeCli, onOpenAgent }, target),
    [projectId, switchTab, showClaudeCli, onOpenAgent]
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
  readonly focusRequest: AgentFocusRequest | null | undefined;
  readonly onFocusHandled: (() => void) | undefined;
  readonly onOpenAgent: AgentSelectionOptions['onOpenAgent'];
}

/** Liga a lateral e o Quadro ao shell: foco vindo de fora e clique nos nós. */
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
    switchTab: controller.switchTab,
    showClaudeCli,
    onOpenAgent: wiring.onOpenAgent
  });
}
