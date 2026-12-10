import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { type TaskTabDto } from '@bento/core-domain';
import {
  panelWidthToRequest,
  rememberPanelWidth,
  rememberTerminalMode,
  rememberedTerminalMode,
  terminalModeScope
} from '../model/claudePanelMemory';

const MIN_PANEL_WIDTH_PX = 280;

export interface ClaudeTerminalModeState {
  /** true = o painel lateral mostra o Claude Code no terminal do Theia, em vez do chat. */
  readonly terminalMode: boolean;
  /** Conta com que a sessão do terminal do Claude foi iniciada (null = desconhecida). */
  readonly accountLabel: string | null;
  readonly error: string | null;
  readonly setTerminalMode: (value: boolean) => void;
  /** Recria a sessão do terminal com a conta ativa agora. Só roda por ação explícita. */
  readonly restartTerminal: () => void;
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
 * Modo guardado por workspace + projeto (sobrevive à página desmontar). Pedido feito antes de as
 * abas carregarem fica pendente e vale assim que houver escopo, como fazia o estado local.
 */
function useRememberedTerminalMode(scope: string | null) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const scopeRef = useRef(scope);
  const pendingRef = useRef<boolean | null>(null);
  scopeRef.current = scope;
  if (scope && pendingRef.current !== null) {
    rememberTerminalMode(scope, pendingRef.current);
    pendingRef.current = null;
  }
  const setTerminalMode = useCallback((value: boolean) => {
    if (scopeRef.current) {
      rememberTerminalMode(scopeRef.current, value);
    } else {
      pendingRef.current = value;
    }
    rerender();
  }, []);
  const terminalMode = scope ? rememberedTerminalMode(scope) : pendingRef.current === true;
  return { terminalMode, setTerminalMode, rerender };
}

/**
 * Largura do painel do CLI: o Theia da aba ativa avisa a largura real a cada mudança e ela vale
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

/**
 * Alterna o painel do Claude entre o chat e o Claude Code no terminal. O chat não é tocado:
 * este hook só avisa o Theia (via main) para mostrar ou esconder o terminal da aba ativa.
 */
export function useClaudeTerminalMode(
  activeTab: TaskTabDto | null | undefined,
  widthPx: number
): ClaudeTerminalModeState {
  const scope = terminalModeScope(activeTab);
  const { terminalMode, setTerminalMode, rerender } = useRememberedTerminalMode(scope);
  usePanelWidthReports(activeTab?.id ?? null, scope, rerender);
  const requestedWidthPx = panelWidthToRequest(scope, Math.max(MIN_PANEL_WIDTH_PX, widthPx));
  const [accountLabel, setAccountLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restartCount, setRestartCount] = useState(0);
  const handledRestartRef = useRef(0);

  const tabId = activeTab?.id ?? null;
  // Só muda quando troca a aba: os campos de TabRef são fixos por aba.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tab = useMemo(() => (activeTab ? toTabRef(activeTab) : null), [tabId]);
  const restartTerminal = useCallback(() => {
    setTerminalMode(true);
    setRestartCount((count) => count + 1);
  }, [setTerminalMode]);

  useEffect(() => {
    if (!tab) {
      return;
    }
    // Cada clique em "reiniciar" vale uma única vez, mesmo se o efeito rodar de novo.
    const restart = restartCount !== handledRestartRef.current;
    handledRestartRef.current = restartCount;
    let cancelled = false;
    const fail = (message: string) => {
      if (!cancelled) {
        setError(message);
        setTerminalMode(false);
      }
    };
    void window.bentoApi.taskTabs
      .setClaudeTerminal({
        visible: terminalMode,
        widthPx: requestedWidthPx,
        tab,
        ...(restart ? { restart: true } : {})
      })
      .then((response) => {
        if (cancelled) {
          return;
        }
        if (!response.ok) {
          return fail(response.error.message);
        }
        setAccountLabel(response.data.accountLabel);
        setError(null);
      })
      .catch((failure: unknown) =>
        fail(failure instanceof Error ? failure.message : 'Falha ao abrir o terminal do Claude.')
      );
    return () => {
      cancelled = true;
    };
  }, [terminalMode, tab, requestedWidthPx, restartCount, setTerminalMode]);

  return { terminalMode, accountLabel, error, setTerminalMode, restartTerminal };
}
