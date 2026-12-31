import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import { type SetClaudeTerminalRequest } from '../../../../shared/contracts/task-tabs-ipc';
import {
  closedPanelOfTab,
  closePanelOfTab,
  rememberPanelWidth,
  rememberTerminalMode,
  rememberedTerminalMode,
  reopenPanelOfTab,
  savedPanelWidth,
  terminalModeScope
} from '../model/claudePanelMemory';

/** `targetTabId`: a aba que recebe o pedido, quando não é a que está à vista (lateral, Quadro). */
type SetTerminalMode = (value: boolean, targetTabId?: string) => void;

export interface ClaudeTerminalModeState {
  /** true = o painel lateral mostra o Claude Code no terminal do Theia, em vez do chat. */
  readonly terminalMode: boolean;
  /** Conta com que a sessão do terminal do Claude foi iniciada (null = desconhecida). */
  readonly accountLabel: string | null;
  readonly error: string | null;
  readonly setTerminalMode: SetTerminalMode;
  /** Recria a sessão do terminal com a conta ativa agora. Só roda por ação explícita. */
  readonly restartTerminal: () => void;
  /** O Claude aberto usa um navegador de uma versão do Bento que saiu do disco. */
  readonly browserOutdated: boolean;
  /** Versão do Claude Code mais velha que a mínima do Bento; null se está em dia. */
  readonly claudeOutdated: string | null;
  /** O Claude aberto não vê as ferramentas novas do bento-ide: versão do Bento com que abriu; null se em dia. */
  readonly toolsOutdated: string | null;
  /** Reabre o Claude na mesma conversa (`--continue`), com a config atual. Só por ação explícita. */
  readonly reopenTerminalKeepingConversation: () => void;
  /** Leva um texto ao Claude da aba, abrindo o painel se preciso. */
  readonly sendPrompt: (prompt: string) => void;
}

type TabRef = Parameters<typeof window.bentoApi.taskTabs.setClaudeTerminal>[0]['tab'];

function toTabRef(tab: TaskTabDto): TabRef {
  return {
    tabId: tab.id,
    tmuxSessionName: tab.tmuxSessionName,
    workspaceDirectory: tab.workspaceDirectory,
    index: tab.index,
    portOffset: tab.portOffset
  };
}

/**
 * CLI ligado vale para toda aba de todo workspace (R86). Entrar numa aba (troca, ou a página
 * montando de novo) esquece que o CLI dela fechou ou falhou: só o botão desliga de vez.
 */
function useRememberedTerminalMode(tabId: string | null) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const tabRef = useRef<string | null>(null);
  // Antes de calcular o modo: num efeito, a aba receberia "esconder" e logo depois "mostrar".
  if (tabId && tabRef.current !== tabId) {
    reopenPanelOfTab(tabId);
  }
  tabRef.current = tabId;
  const setTerminalMode = useCallback((value: boolean, targetTabId?: string) => {
    // Pedido explícito: esquece que o CLI fechou (ou falhou) nesta aba.
    const tabToReopen = targetTabId ?? tabRef.current;
    if (tabToReopen) {
      reopenPanelOfTab(tabToReopen);
    }
    rememberTerminalMode(value);
    rerender();
  }, []);
  const terminalMode = rememberedTerminalMode() && closedPanelOfTab(tabId) === undefined;
  return { terminalMode, setTerminalMode, rerender };
}

/**
 * Largura do painel do CLI: o Theia da aba ativa avisa o que a pessoa arrastou e isso vale
 * para todas as abas do projeto. Avisos de outra aba (hibernada, escondida) são ignorados.
 */
function usePanelWidthReports(activeTabId: string | null, scope: string | null, onChange: () => void): void {
  useEffect(
    () =>
      window.bentoApi.taskTabs.onClaudePanelWidth((event) => {
        if (event.tabId === activeTabId && rememberPanelWidth(scope, event.widthPx)) {
          onChange();
        }
      }),
    [activeTabId, scope, onChange]
  );
}

/** O Theia avisa quando o CLI de uma aba fecha ou falha sem o Bento pedir. */
function usePanelStateReports(onChange: () => void): void {
  useEffect(
    () =>
      window.bentoApi.taskTabs.onClaudePanelState((event) => {
        closePanelOfTab(event.tabId, event.state === 'failed' ? (event.message ?? 'Falha ao abrir o terminal do Claude.') : null);
        onChange();
      }),
    [onChange]
  );
}

type OnceRequest = Pick<SetClaudeTerminalRequest, 'restart' | 'resume' | 'prompt'>;

/**
 * Pedidos explícitos ao Claude (↺ abre conversa nova; reabrir mantém a conversa; texto da Revisão).
 * Cada pedido vale uma única vez, mesmo se o efeito que o consome rodar de novo.
 */
function useOnceRequests(setTerminalMode: SetTerminalMode) {
  const [requestCount, setRequestCount] = useState(0);
  const pendingRef = useRef<OnceRequest>({});
  const request = useCallback(
    (once: OnceRequest) => {
      pendingRef.current = once;
      setTerminalMode(true);
      setRequestCount((count) => count + 1);
    },
    [setTerminalMode]
  );
  const takeRequest = useCallback((): OnceRequest => {
    const once = pendingRef.current;
    pendingRef.current = {};
    return once;
  }, []);
  const restartTerminal = useCallback(() => request({ restart: true, resume: false }), [request]);
  const reopenTerminalKeepingConversation = useCallback(() => request({ restart: true, resume: true }), [request]);
  const sendPrompt = useCallback((prompt: string) => request({ prompt }), [request]);
  return { requestCount, takeRequest, restartTerminal, reopenTerminalKeepingConversation, sendPrompt };
}

/**
 * Alterna o painel do Claude entre o chat e o Claude Code no terminal. O chat não é tocado:
 * este hook só avisa o Theia (via main) para mostrar ou esconder o terminal da aba ativa.
 */
export function useClaudeTerminalMode(activeTab: TaskTabDto | null | undefined): ClaudeTerminalModeState {
  const scope = terminalModeScope(activeTab);
  const { terminalMode, setTerminalMode, rerender } = useRememberedTerminalMode(activeTab?.id ?? null);
  usePanelStateReports(rerender);
  usePanelWidthReports(activeTab?.id ?? null, scope, rerender);
  const savedWidthPx = savedPanelWidth(scope);
  const [accountLabel, setAccountLabel] = useState<string | null>(null);
  const error = closedPanelOfTab(activeTab?.id ?? null) ?? null;
  const [browserOutdated, setBrowserOutdated] = useState(false);
  const [claudeOutdated, setClaudeOutdated] = useState<string | null>(null);
  const [toolsOutdated, setToolsOutdated] = useState<string | null>(null);
  const { requestCount, takeRequest, restartTerminal, reopenTerminalKeepingConversation, sendPrompt } = useOnceRequests(setTerminalMode);

  const tabId = activeTab?.id ?? null;
  // Só muda quando troca a aba: os campos de TabRef são fixos por aba.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tab = useMemo(() => (activeTab ? toTabRef(activeTab) : null), [tabId]);

  useEffect(() => {
    if (!tab) {
      return;
    }
    let cancelled = false;
    const fail = (message: string) => {
      if (!cancelled) {
        closePanelOfTab(tab.tabId, message);
        rerender();
      }
    };
    void window.bentoApi.taskTabs
      .setClaudeTerminal({
        visible: terminalMode,
        widthPx: savedWidthPx,
        tab,
        ...takeRequest()
      })
      .then((response) => {
        if (cancelled) {
          return;
        }
        if (!response.ok) {
          return fail(response.error.message);
        }
        setAccountLabel(response.data.accountLabel);
        setBrowserOutdated(response.data.browserOutdated);
        setClaudeOutdated(response.data.claudeOutdated);
        setToolsOutdated(response.data.toolsOutdated);
      })
      .catch((failure: unknown) =>
        fail(failure instanceof Error ? failure.message : 'Falha ao abrir o terminal do Claude.')
      );
    return () => {
      cancelled = true;
    };
  }, [terminalMode, tab, savedWidthPx, requestCount, takeRequest, rerender]);

  return { terminalMode, accountLabel, error, setTerminalMode, restartTerminal, browserOutdated, claudeOutdated, toolsOutdated, reopenTerminalKeepingConversation, sendPrompt };
}
