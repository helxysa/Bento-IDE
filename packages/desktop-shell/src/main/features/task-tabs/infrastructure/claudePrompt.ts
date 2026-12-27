/** O que cabe na linha de comando do Windows junto do resto (`claudeCommandLine.spec`). */
const LAUNCH_LIMIT = 8000;

export interface ClaudePrompt {
  /** O Claude que nasce agora já abre com o pedido. */
  readonly launch: { readonly initialPrompt?: string };
  /** O que já estava aberto o recebe pelo terminal, como uma colagem. */
  readonly view: { readonly paste?: string };
}

/** Por onde um pedido (`open_tab`, comentário da Revisão) chega ao Claude da aba. */
export function claudePrompt(text: string | undefined, born: boolean): ClaudePrompt {
  // Sem caracteres de controle: um trecho de código com ESC fecharia a colagem e o resto viraria tecla.
  const prompt = text?.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '');
  if (!prompt) {
    return { launch: {}, view: {} };
  }
  if (!born) {
    // Sem Enter: com um pedido de permissão na tela, ele aprovaria algo. Quem envia é a pessoa.
    return { launch: {}, view: { paste: `\u001b[200~${prompt}\u001b[201~` } };
  }
  if (prompt.length > LAUNCH_LIMIT) {
    throw new Error('O texto é grande demais para abrir o Claude com ele. Abra o Claude da aba e envie de novo.');
  }
  return { launch: { initialPrompt: prompt }, view: {} };
}
