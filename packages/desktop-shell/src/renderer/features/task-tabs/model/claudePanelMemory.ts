/**
 * Estado do painel do Claude por workspace + projeto, fora do React: a página da IDE desmonta ao
 * voltar para a primeira página, mas a view do Theia e o tmux continuam vivos.
 * - modo (CLI ou chat): sem isto a página voltava no chat e mandava esconder o CLI aberto;
 * - largura real do painel do CLI: cada aba tem o próprio Theia, então a largura que a pessoa
 *   deixou numa aba precisa valer para as outras abas do mesmo projeto.
 */
const terminalModes = new Map<string, boolean>();
const panelWidths = new Map<string, number>();

export function terminalModeScope(
  tab: { readonly workspaceId: string; readonly projectId: string } | null | undefined
): string | null {
  return tab ? `${tab.workspaceId}:${tab.projectId}` : null;
}

export function rememberedTerminalMode(scope: string | null): boolean {
  return scope ? terminalModes.get(scope) === true : false;
}

export function rememberTerminalMode(scope: string | null, value: boolean): void {
  if (scope) {
    terminalModes.set(scope, value);
  }
}

/** Guarda a largura medida pelo Theia; devolve true se mudou. */
export function rememberPanelWidth(scope: string | null, widthPx: number): boolean {
  const normalized = Math.round(widthPx);
  if (!scope || normalized <= 0 || panelWidths.get(scope) === normalized) {
    return false;
  }
  panelWidths.set(scope, normalized);
  return true;
}

/** Largura a pedir ao Theia: a última real do projeto; antes do primeiro uso, o padrão. */
export function panelWidthToRequest(scope: string | null, defaultWidthPx: number): number {
  return (scope ? panelWidths.get(scope) : undefined) ?? defaultWidthPx;
}
