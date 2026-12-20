import { type FrontendApplicationContribution } from '@theia/core/lib/browser';
import { injectable } from '@theia/core/shared/inversify';
import * as monaco from '@theia/monaco-editor-core';
import { PYTHON_SNIPPETS } from './snippets/pythonSnippets.js';
import { TYPESCRIPT_SNIPPETS } from './snippets/typescriptSnippets.js';
import { type EditorSnippet, VUE_SNIPPETS } from './snippets/vueSnippets.js';

/** Linguagem do editor → snippets no estilo dos projetos (somam-se aos das extensões embutidas). */
const SNIPPETS_BY_LANGUAGE: Readonly<Record<string, ReadonlyArray<EditorSnippet>>> = {
  vue: VUE_SNIPPETS,
  typescript: TYPESCRIPT_SNIPPETS,
  typescriptreact: TYPESCRIPT_SNIPPETS,
  python: PYTHON_SNIPPETS
};

/** Sugestões de snippet por linguagem, no autocompletar do Monaco. */
@injectable()
export class BentoSnippetsContribution implements FrontendApplicationContribution {
  public onStart(): void {
    for (const [language, snippets] of Object.entries(SNIPPETS_BY_LANGUAGE)) {
      monaco.languages.registerCompletionItemProvider(language, {
        provideCompletionItems: (model, position) => {
          const word = model.getWordUntilPosition(position);
          const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
          return {
            suggestions: snippets.map((snippet) => ({
              label: snippet.prefix,
              kind: monaco.languages.CompletionItemKind.Snippet,
              detail: snippet.description,
              documentation: snippet.body.join('\n'),
              insertText: snippet.body.join('\n'),
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              range
            }))
          };
        }
      });
    }
  }
}
