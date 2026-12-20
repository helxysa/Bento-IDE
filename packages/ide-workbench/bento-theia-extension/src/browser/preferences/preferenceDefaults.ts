/** Padrões de preferência do editor do Bento. Só o padrão muda: o que a pessoa salvou vence. */

/** Fonte do código (editor, terminal do Theia e do Claude), embutida no app (`@fontsource/jetbrains-mono`, OFL). */
export const CODE_FONT_FAMILY = "'JetBrains Mono', 'Droid Sans Mono', monospace";

export const BENTO_PREFERENCE_DEFAULTS: Readonly<Record<string, string | boolean>> = {
  'editor.fontFamily': CODE_FONT_FAMILY,
  'terminal.integrated.fontFamily': CODE_FONT_FAMILY,
  'editor.fontLigatures': false,
  /**
   * Sem a pergunta "confia nos autores?" a cada aba: a pasta é do próprio projeto, que o Claude da
   * aba já roda; com a pergunta aberta as extensões (Vue, TS, Prettier) nem sobem.
   */
  'security.workspace.trust.enabled': false,
  /**
   * Vue: o servidor do Volar roda o TypeScript do `.vue` sozinho. O modo híbrido remenda a extensão
   * de TypeScript em memória e, no Theia, depende de qual extensão acorda primeiro (falha às vezes).
   */
  'vue.server.hybridMode': false
};

/** Linguagens que o Prettier formata: nelas ele é o formatador (sem perguntar qual usar). */
export const PRETTIER_LANGUAGES: ReadonlyArray<string> = [
  'javascript',
  'javascriptreact',
  'typescript',
  'typescriptreact',
  'vue',
  'json',
  'jsonc',
  'css',
  'scss',
  'less',
  'html',
  'markdown',
  'yaml'
];

export const PRETTIER_FORMATTER = 'esbenp.prettier-vscode';
