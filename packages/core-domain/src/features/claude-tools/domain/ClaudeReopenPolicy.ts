/** Parado há pelo menos isto para o Bento reabrir o Claude sozinho. */
export const REOPEN_IDLE_SEC = 2 * 60;

/** Título do pane começando com spinner braille = o Claude está trabalhando. */
const WORKING_TITLE = /^[⠀-⣿]/u;
const ESC = String.fromCharCode(27);
/** Texto apagado (sugestão do CLI no campo de digitação) não é rascunho da pessoa. */
const DIM_RUN = new RegExp(`${ESC}\\[(?:0;)?2m[^${ESC}]*`, 'g');
const ANSI = new RegExp(`${ESC}\\[[0-9;:]*[A-Za-z]`, 'g');
const EMPTY_PROMPT = /^[\s│|]*[❯>][\s │|]*$/;
const PROMPT = /^[\s│|]*[❯>]/;
/** Rodapé do CLI enquanto trabalha: o campo fica vazio e o título nem sempre mostra o spinner. */
const WORKING_HINT = 'esc to interrupt';

/**
 * O campo de digitação está vazio? O último "❯" da tela precisa estar sozinho: menu de permissão
 * ("❯ 1. Yes"), rascunho ou tela que o Bento não reconhece contam como ocupado.
 */
export function promptIsEmpty(screen: string): boolean {
  const lines = screen.replace(DIM_RUN, '').replace(ANSI, '').split('\n');
  const last = lines.filter((line) => PROMPT.test(line)).pop();
  return last !== undefined && EMPTY_PROMPT.test(last);
}

export interface ClaudeSessionSnapshot {
  readonly paneTitle: string;
  readonly lastActivityEpochSec: number;
  readonly screen: string;
  /** Há comando do Claude ainda rodando (inclusive em segundo plano). */
  readonly hasRunningCommand: boolean;
}

export function canReopenClaude(session: ClaudeSessionSnapshot, nowSec: number): boolean {
  return (
    !WORKING_TITLE.test(session.paneTitle) &&
    !session.screen.includes(WORKING_HINT) &&
    !session.hasRunningCommand &&
    session.lastActivityEpochSec > 0 &&
    nowSec - session.lastActivityEpochSec >= REOPEN_IDLE_SEC &&
    promptIsEmpty(session.screen)
  );
}
