import { type ActiveClaudeAccount } from './claudeLauncherTypes';

/**
 * Sessões em segundo plano do Claude (`--bg`, tela de agentes) rodam num daemon único por usuário,
 * compartilhado por todas as abas: uma sessão podia herdar o bento-browser de outra aba. Desligado aqui.
 */
const ISOLATED_TAB_ENV = { CLAUDE_CODE_DISABLE_AGENT_VIEW: '1' } as const;

/** Só contas de login (OAuth) apontam CLAUDE_CONFIG_DIR; nenhuma credencial passa por aqui. */
export function sessionEnvironment(account: ActiveClaudeAccount | null): {
  environment: Record<string, string>;
  unsetEnvironment?: string[];
} {
  if (account?.authKind !== 'oauth_cli' || account.configDir === null) {
    return { environment: { ...ISOLATED_TAB_ENV } };
  }
  return {
    environment: { ...ISOLATED_TAB_ENV, CLAUDE_CONFIG_DIR: account.configDir },
    unsetEnvironment: ['ANTHROPIC_API_KEY']
  };
}

/** Pasta de config com que o Claude vai rodar; null = a padrão da pessoa. */
export function configDirOf(account: ActiveClaudeAccount | null): string | null {
  return account?.authKind === 'oauth_cli' ? account.configDir : null;
}

/** Ao sair do claude, a sessão continua num shell em vez de fechar o terminal. */
export function keepShellAfter(claudeCommand: string): string {
  return `${claudeCommand}; exec "\${SHELL:-sh}" -l`;
}

/** Pedido inicial só na conversa que nasce agora; retomada e sessão que já existia nunca o recebem. */
export function freshPrompt(initialPrompt: string | undefined, resume: boolean, existed: boolean): { readonly initialPrompt?: string } {
  return initialPrompt && !resume && !existed ? { initialPrompt } : {};
}
