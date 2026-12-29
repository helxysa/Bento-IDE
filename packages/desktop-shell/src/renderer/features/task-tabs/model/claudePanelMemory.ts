/**
 * Estado do painel do Claude, fora do React: a página da IDE desmonta ao voltar para a primeira
 * página, mas a view do Theia e o tmux continuam vivos.
 * - CLI ligado: um só, para toda aba de todo workspace, e guardado ao fechar o app (R86);
 * - largura do painel do CLI arrastada pela pessoa: cada aba tem o próprio Theia, então a largura que a pessoa
 *   deixou numa aba precisa valer para as outras abas do mesmo projeto (e guardada no localStorage).
 */
const CLI_OPEN_KEY = 'bento.claudeCliOpen';
/** null = ainda não lido do localStorage. */
let cliOpen: boolean | null = null;
/** Abas em que o CLI fechou ou falhou (valor = motivo da falha): o botão apaga só nelas. */
const closedTabs = new Map<string, string | null>();
const PANEL_WIDTHS_KEY = 'bento.claudePanelWidths.v2';
/** Menor que isto não é escolha da pessoa (e o Theia não mostra). */
const MIN_SAVED_WIDTH_PX = 280;

const panelWidths = new Map<string, number>(loadPanelWidths());

/** A largura do CLI sobrevive a fechar o app (antes voltava ao padrão, encolhida, a cada abertura). */
function loadPanelWidths(): Array<[string, number]> {
  try {
    const raw: unknown = JSON.parse(globalThis.localStorage?.getItem(PANEL_WIDTHS_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object') {
      return [];
    }
    return Object.entries(raw).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] >= MIN_SAVED_WIDTH_PX);
  } catch {
    return [];
  }
}

function savePanelWidths(): void {
  try {
    globalThis.localStorage?.setItem(PANEL_WIDTHS_KEY, JSON.stringify(Object.fromEntries(panelWidths)));
  } catch {
    // Sem localStorage (teste): fica só na memória.
  }
}

export function terminalModeScope(
  tab: { readonly workspaceId: string; readonly projectId: string } | null | undefined
): string | null {
  return tab ? `${tab.workspaceId}:${tab.projectId}` : null;
}

export function rememberedTerminalMode(): boolean {
  if (cliOpen === null) {
    try {
      cliOpen = globalThis.localStorage?.getItem(CLI_OPEN_KEY) === 'true';
    } catch {
      cliOpen = false;
    }
  }
  return cliOpen;
}

export function rememberTerminalMode(value: boolean): void {
  cliOpen = value;
  try {
    globalThis.localStorage?.setItem(CLI_OPEN_KEY, String(value));
  } catch {
    // Sem localStorage: fica só na memória.
  }
}

/** Guarda a largura medida pelo Theia; devolve true se mudou. */
export function rememberPanelWidth(scope: string | null, widthPx: number): boolean {
  const normalized = Math.round(widthPx);
  if (!scope || normalized < MIN_SAVED_WIDTH_PX || panelWidths.get(scope) === normalized) {
    return false;
  }
  panelWidths.set(scope, normalized);
  savePanelWidths();
  return true;
}

/** O que a pessoa deixou arrastando neste projeto; null = o Theia usa os 40% da janela. */
export function savedPanelWidth(scope: string | null): number | null {
  return (scope ? panelWidths.get(scope) : undefined) ?? null;
}

export function closePanelOfTab(tabId: string, reason: string | null): void {
  closedTabs.set(tabId, reason);
}

export function reopenPanelOfTab(tabId: string): void {
  closedTabs.delete(tabId);
}

/** undefined = o CLI não fechou nesta aba; null = fechou; texto = falhou. */
export function closedPanelOfTab(tabId: string | null): string | null | undefined {
  return tabId ? closedTabs.get(tabId) : undefined;
}
