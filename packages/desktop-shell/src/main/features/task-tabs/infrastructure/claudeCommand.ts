import { buildIdeGuidance, competingBrowserArgs, type ToolsSettingsDto } from '@bento/core-domain';
import { shellQuote } from './TmuxCliSessionAdapter';

export interface ConversationFlags {
  /** Conversa da aba a retomar (`--resume`); null = `--continue` da pasta. */
  readonly resumeId: string | null;
  /** Id da conversa nova (`--session-id`), também no fallback quando a retomada falha. */
  readonly sessionId: string | null;
}

/** Retomada falhou (conversa apagada, conta trocada): avisa no terminal e abre uma nova. */
const RESUME_FAILED_NOTICE = 'A conversa anterior desta aba não foi encontrada; abrindo uma nova.';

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
  options: { readonly cliSettings?: Record<string, unknown> | null; readonly resume?: boolean; readonly paramRules?: boolean } & Partial<ConversationFlags> = {}
): string {
  const { resume = false, resumeId = null, sessionId = null } = options;
  const flags = claudeFlags(mcpConfig, settings, options);
  const fresh = [claudeBin, ...(sessionId ? ['--session-id', sessionId] : []), ...flags].map(shellQuote).join(' ');
  if (resume && resumeId) {
    const notice = `printf '\\n%s\\n\\n' ${shellQuote(RESUME_FAILED_NOTICE)}`;
    return `${[claudeBin, '--resume', resumeId, ...flags].map(shellQuote).join(' ')} || { ${notice}; ${fresh}; }`;
  }
  // Sem conversa para continuar (pasta ou conta trocada), o CLI sai com erro: abre uma nova.
  return resume ? `${[claudeBin, '--continue', ...flags].map(shellQuote).join(' ')} || ${fresh}` : fresh;
}

function claudeFlags(
  mcpConfig: string | null,
  settings: ToolsSettingsDto,
  { cliSettings = null, paramRules = true }: { readonly cliSettings?: Record<string, unknown> | null; readonly paramRules?: boolean }
): string[] {
  const flags: string[] = [];
  if (cliSettings) {
    flags.push('--settings', JSON.stringify(cliSettings));
  }
  // Sem --mcp-config não há bento-browser; CLI antigo leria a regra por parâmetro como a ferramenta inteira.
  flags.push(...competingBrowserArgs({ ...settings, browserEnabled: settings.browserEnabled && mcpConfig !== null && paramRules }));
  if (mcpConfig) {
    flags.push('--mcp-config', mcpConfig, '--append-system-prompt', buildIdeGuidance(settings));
  }
  return flags;
}
