import { buildIdeGuidance, competingBrowserArgs, competingBrowserDenials, type SessionCommand, type ToolsSettingsDto, worktreeDenyRules } from '@bento/core-domain';
import { programCall } from '../../../shared/programCall';

export interface ConversationFlags {
  /** Conversa da aba a retomar (`--resume`); null = `--continue` da pasta. */
  readonly resumeId: string | null;
  /** Id da conversa nova (`--session-id`), também no fallback quando a retomada falha. */
  readonly sessionId: string | null;
}

/** Retomada falhou (conversa apagada, conta trocada): avisa no terminal e abre uma nova. */
const RESUME_FAILED_NOTICE = 'A conversa anterior desta aba não foi encontrada; abrindo uma nova.';

export interface ClaudeCommandOptions extends Partial<ConversationFlags> {
  readonly cliSettings?: Record<string, unknown> | null;
  readonly resume?: boolean;
  readonly paramRules?: boolean;
  /** MCPs da pessoa e do projeto que a conta não tem (R81). */
  readonly extraMcpConfig?: string | null;
  /**
   * Pedido com que o Claude abre: aba do `open_tab` ou comentário da Revisão (argumento posicional:
   * `claude "<pedido>"` abre a sessão interativa já com a mensagem, conferido no `claude --help`).
   */
  readonly initialPrompt?: string;
}

/**
 * Só flags oficiais do CLI (`--continue`, `--resume`, `--session-id`, `--mcp-config`, `--disallowedTools`, `--no-chrome`,
 * `--append-system-prompt`, `--settings`): o binário do Claude Code segue sem modificação, e nada muda fora do Bento.
 * `--disallowedTools` recebe vários valores; a flag seguinte encerra a lista.
 * `--settings` com `autoMemoryDirectory` (documentado em "Storage location" da memória) põe a
 * memória de todas as abas e contas do projeto numa pasta só; `hooks` (PostToolUse) registra os
 * arquivos que o Claude tocou, para a ordem da Revisão.
 */
export function buildClaudeCommand(
  claudeBin: string,
  mcpConfig: string | null,
  settings: ToolsSettingsDto,
  options: ClaudeCommandOptions = {}
): SessionCommand {
  const { resume = false, resumeId = null, sessionId = null } = options;
  const flags = claudeFlags(mcpConfig, settings, options);
  // Pedido inicial (`open_tab`) logo depois do binário: as listas (`--disallowedTools`) comeriam o que viesse depois.
  const prompt = options.initialPrompt ? [options.initialPrompt] : [];
  const fresh = [...(sessionId ? ['--session-id', sessionId] : []), ...flags];
  if (!resume) {
    return { kind: 'program', run: programCall(claudeBin, [...prompt, ...fresh]) };
  }
  // Sem conversa para continuar (pasta ou conta trocada), o CLI sai com erro: abre uma nova. Sem o pedido:
  // o Claude que cai no meio do trabalho também passa por aqui, e ele rodaria de novo sozinho.
  return {
    kind: 'program',
    run: programCall(claudeBin, [...prompt, ...(resumeId ? ['--resume', resumeId] : ['--continue']), ...flags]),
    fallback: { run: programCall(claudeBin, fresh), notice: resumeId ? RESUME_FAILED_NOTICE : null }
  };
}

function claudeFlags(
  mcpConfig: string | null,
  settings: ToolsSettingsDto,
  { cliSettings = null, paramRules = true, extraMcpConfig = null }: ClaudeCommandOptions
): string[] {
  const flags: string[] = [];
  const sessionSettings = withDenials(cliSettings, settings);
  if (sessionSettings) {
    flags.push('--settings', JSON.stringify(sessionSettings));
  }
  // Sem --mcp-config não há bento-browser; CLI antigo leria a regra por parâmetro como a ferramenta inteira.
  const worktreeRules = worktreeDenyRules(mcpConfig !== null, paramRules);
  flags.push(...competingBrowserArgs({ ...settings, browserEnabled: settings.browserEnabled && mcpConfig !== null && paramRules }, worktreeRules));
  const mcpFiles = [mcpConfig, extraMcpConfig].filter((file): file is string => file !== null);
  if (mcpFiles.length > 0) {
    flags.push('--mcp-config', ...mcpFiles);
  }
  if (mcpConfig) {
    flags.push('--append-system-prompt', buildIdeGuidance(settings));
  }
  return flags;
}

function withDenials(cliSettings: Record<string, unknown> | null, settings: ToolsSettingsDto): Record<string, unknown> | null {
  const denials = competingBrowserDenials(settings);
  if (denials.length === 0) {
    return cliSettings;
  }
  const already = (cliSettings?.deniedMcpServers ?? []) as ReadonlyArray<{ serverName?: string }>;
  const missing = denials.filter(({ serverName }) => !already.some((denied) => denied.serverName === serverName));
  return { ...cliSettings, deniedMcpServers: [...already, ...missing] };
}
