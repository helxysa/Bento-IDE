/** Escolhas da tela "Ferramentas": valem para o próximo Claude CLI aberto em cada aba. */
export interface ToolsSettingsDto {
  /** Navegador da aba: Chromium headless + MCP bento-browser + globo na barra. */
  readonly browserEnabled: boolean;
  /** Tira do Claude do Bento os navegadores que disputam com o bento-browser. */
  readonly blockCompetingBrowsers: boolean;
  /** Cada comando que o Claude roda abre um terminal no Code com a saída ao vivo, na pasta dele. */
  readonly commandMirror: boolean;
  /** Espelha também comandos que só leem (ls, cat, grep, git status...). */
  readonly mirrorReadOnlyCommands: boolean;
  /** Navegador econômico: as ações não devolvem a página inteira e prints vão só para arquivo. */
  readonly browserLean: boolean;
  /** Release rápida: o app procura versão nova a cada 3 min (dias de muitos fixes), em vez de a cada 6 h. */
  readonly hotRelease: boolean;
  /** Depois de reiniciar o computador: telas voltam pela foto e os comandos marcados religam (R65). */
  readonly restoreAfterReboot: boolean;
  /** Instala as skills do Bento sem perguntar em projeto que ainda não tem nenhuma (desligado: a barra pergunta). */
  readonly autoInstallSkills: boolean;
}

export const DEFAULT_TOOLS_SETTINGS: ToolsSettingsDto = {
  browserEnabled: true,
  blockCompetingBrowsers: true,
  commandMirror: true,
  mirrorReadOnlyCommands: false,
  browserLean: false,
  hotRelease: false,
  restoreAfterReboot: true,
  autoInstallSkills: false
};

/** Servidores MCP de navegador que competem com o bento-browser (nomes como o Claude Code os registra). */
export const COMPETING_BROWSER_MCP_SERVERS = ['playwright', 'claude-in-chrome'] as const;

/**
 * Variantes caras ou fora do plano do bento-browser, negadas por parâmetro (Claude Code 2.1.352+,
 * conferido com o Claude real: `true` casa o booleano e `*` casa o resto do texto). O resto da
 * ferramenta continua liberado: print só da parte visível, requisições sem as estáticas, http(s).
 */
export const COSTLY_BROWSER_VARIANTS = [
  'mcp__bento-browser__browser_take_screenshot(fullPage:true)',
  'mcp__bento-browser__browser_take_screenshot(scale:device)',
  'mcp__bento-browser__browser_network_requests(static:true)',
  'mcp__bento-browser__browser_navigate(url:file:*)'
] as const;

/**
 * Argumentos extras do `claude` para o bloqueio. `mcp__<servidor>` casa todas as ferramentas do
 * servidor (doc oficial de permissões); `--no-chrome` desliga o Claude in Chrome só nesta sessão.
 */
export function competingBrowserArgs(settings: ToolsSettingsDto, extraRules: ReadonlyArray<string> = []): ReadonlyArray<string> {
  const competing = settings.blockCompetingBrowsers ? COMPETING_BROWSER_MCP_SERVERS.map((server) => `mcp__${server}`) : [];
  const costly = settings.browserEnabled ? COSTLY_BROWSER_VARIANTS : [];
  const rules = [...competing, ...costly, ...extraRules];
  return [...(rules.length > 0 ? ['--disallowedTools', ...rules] : []), ...(settings.blockCompetingBrowsers ? ['--no-chrome'] : [])];
}

/**
 * `--disallowedTools` só esconde as ferramentas: o servidor do projeto ainda sobe e gasta memória.
 * `deniedMcpServers` (no `--settings` da aba) impede a subida. O Claude in Chrome já sai pelo `--no-chrome`.
 */
export function competingBrowserDenials(settings: ToolsSettingsDto): ReadonlyArray<{ readonly serverName: string }> {
  return settings.blockCompetingBrowsers ? [{ serverName: 'playwright' }] : [];
}

/**
 * Com o MCP do IDE, worktree só pelo `create_worktree` (sai com links e `.env` e aparece na aba).
 * Conferido com o Claude Code 2.1.357 real: a regra de prefixo também pega `cd x && git worktree add`.
 * A forma com `*` no meio (`git -C <pasta> worktree add`) só com CLI novo (o mesmo das regras por parâmetro).
 * Sem o MCP, nada é negado: o Claude volta a poder criar worktree pelo Bash.
 */
export function worktreeDenyRules(ideMcp: boolean, wildcard: boolean): ReadonlyArray<string> {
  if (!ideMcp) {
    return [];
  }
  return ['Bash(git worktree add:*)', ...(wildcard ? ['Bash(git -C * worktree add*)'] : [])];
}
