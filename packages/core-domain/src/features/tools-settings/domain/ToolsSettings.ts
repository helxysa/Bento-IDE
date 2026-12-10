/** Escolhas da tela "Ferramentas": valem para o próximo Claude CLI aberto em cada aba. */
export interface ToolsSettingsDto {
  /** Navegador da aba: Chromium headless + MCP bento-browser + globo na barra. */
  readonly browserEnabled: boolean;
  /** Tira do Claude do Bento os navegadores que disputam com o bento-browser. */
  readonly blockCompetingBrowsers: boolean;
}

export const DEFAULT_TOOLS_SETTINGS: ToolsSettingsDto = {
  browserEnabled: true,
  blockCompetingBrowsers: true
};

/** Servidores MCP de navegador que competem com o bento-browser (nomes como o Claude Code os registra). */
export const COMPETING_BROWSER_MCP_SERVERS = ['playwright', 'claude-in-chrome'] as const;

/**
 * Argumentos extras do `claude` para o bloqueio. `mcp__<servidor>` casa todas as ferramentas do
 * servidor (doc oficial de permissões); `--no-chrome` desliga o Claude in Chrome só nesta sessão.
 */
export function competingBrowserArgs(settings: ToolsSettingsDto): ReadonlyArray<string> {
  if (!settings.blockCompetingBrowsers) {
    return [];
  }
  return ['--disallowedTools', ...COMPETING_BROWSER_MCP_SERVERS.map((server) => `mcp__${server}`), '--no-chrome'];
}
