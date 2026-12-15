import { type FrontendApplicationContribution } from '@theia/core/lib/browser';
import { injectable } from '@theia/core/shared/inversify';
import * as monaco from '@theia/monaco-editor-core';

interface LanguageSpec {
  readonly id: string;
  readonly aliases: ReadonlyArray<string>;
  readonly extensions: ReadonlyArray<string>;
}

/**
 * Linguagens sem extensão embutida. TS/TSX, JS/JSX, HTML, CSS/SCSS e Vue vêm das extensões VS Code
 * (gramáticas TextMate oficiais, `app-browser/package.json` → `theiaPlugins`): nada delas aqui.
 */
const MONARCH_LANGUAGES: ReadonlyArray<LanguageSpec> = [
  { id: 'json', aliases: ['JSON'], extensions: ['.json', '.jsonc'] },
  { id: 'markdown', aliases: ['Markdown', 'md'], extensions: ['.md', '.mdx'] },
  { id: 'yaml', aliases: ['YAML', 'Lockfile'], extensions: ['.yml', '.yaml', '.lock'] },
  { id: 'shell', aliases: ['Shell', 'Bash'], extensions: ['.sh', '.bash', '.zsh', '.env'] },
  { id: 'python', aliases: ['Python', 'py'], extensions: ['.py'] }
];

const TS_JS_MONARCH: monaco.languages.IMonarchLanguage = {
  keywords: [
    'import', 'export', 'from', 'default', 'as', 'const', 'let', 'var', 'function',
    'return', 'if', 'else', 'switch', 'case', 'break', 'continue', 'for', 'while',
    'do', 'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends', 'implements',
    'interface', 'type', 'enum', 'namespace', 'public', 'private', 'protected',
    'readonly', 'abstract', 'static', 'async', 'await', 'typeof', 'instanceof',
    'keyof', 'in', 'of', 'void', 'satisfies', 'declare'
  ],
  typeKeywords: [
    'string', 'number', 'boolean', 'unknown', 'never', 'object', 'symbol', 'bigint',
    'Promise', 'ReadonlyArray', 'Record', 'Partial', 'Pick', 'Omit', 'Map', 'Set', 'Array'
  ],
  constants: ['true', 'false', 'null', 'undefined', 'this', 'super'],
  tokenizer: {
    root: [
      [/\/\/.*$/, 'comment'],
      [/\/\*/, 'comment', '@comment'],
      [/@[a-zA-Z_$][\w$]*/, 'annotation'],
      [/"([^"\\]|\\.)*"/, 'string'],
      [/'([^'\\]|\\.)*'/, 'string'],
      [/`/, 'string', '@template'],
      [/\b\d+(\.\d+)?\b/, 'number'],
      [/\b[A-Z][\w$]*\b/, 'type.identifier'],
      [
        /[a-zA-Z_$][\w$]*/,
        {
          cases: {
            '@keywords': 'keyword',
            '@typeKeywords': 'type',
            '@constants': 'constant',
            '@default': 'identifier'
          }
        }
      ],
      [/[{}()[\]]/, 'delimiter.bracket'],
      [/[=:<>!+\-*/&|?]+/, 'operator']
    ],
    comment: [
      [/[^/*]+/, 'comment'],
      [/\*\//, 'comment', '@pop'],
      [/[/*]/, 'comment']
    ],
    template: [
      [/\$\{/, { token: 'delimiter.bracket', next: '@root' }],
      [/[^\\`$]+/, 'string'],
      [/\\./, 'string.escape'],
      [/`/, 'string', '@pop']
    ]
  }
};

const JSON_MONARCH: monaco.languages.IMonarchLanguage = {
  tokenizer: {
    root: [
      [/"[^"]*"(?=\s*:)/, 'key'],
      [/"([^"\\]|\\.)*"/, 'string'],
      [/\b\d+(\.\d+)?\b/, 'number'],
      [/\b(true|false|null)\b/, 'constant'],
      [/[{}[\],:]/, 'delimiter']
    ]
  }
};

const MARKDOWN_MONARCH: monaco.languages.IMonarchLanguage = {
  tokenizer: {
    root: [
      [/^#{1,6}\s.*$/, 'keyword'],
      [/```.*$/, 'string'],
      [/`[^`]+`/, 'string'],
      [/\*\*[^*]+\*\*/, 'type.identifier'],
      [/^\s*[-*+]\s/, 'operator'],
      [/\[[^\]]+\]\([^)]+\)/, 'annotation']
    ]
  }
};

const GENERIC_CONFIG_MONARCH: monaco.languages.IMonarchLanguage = {
  tokenizer: {
    root: [
      [/#.*$/, 'comment'],
      [/\/\/.*$/, 'comment'],
      [/^[a-zA-Z0-9_.-]+(?=\s*[:=])/, 'key'],
      [/"([^"\\]|\\.)*"/, 'string'],
      [/'([^'\\]|\\.)*'/, 'string'],
      [/\b(true|false|null|yes|no)\b/, 'constant'],
      [/\b\d+(\.\d+)?\b/, 'number']
    ]
  }
};

function detectLanguageByPath(uriPath: string): string | null {
  const lower = uriPath.toLowerCase();
  for (const spec of MONARCH_LANGUAGES) {
    if (spec.extensions.some((ext) => lower.endsWith(ext))) {
      return spec.id;
    }
  }
  return null;
}

@injectable()
export class BentoDraculaSyntaxContribution implements FrontendApplicationContribution {
  public initialize(): void {
    this.registerLanguagesAndTokenizers();
  }

  public onStart(): void {
    this.retagExistingModels();
    monaco.editor.onDidCreateModel((model) => {
      this.ensureModelLanguage(model);
    });
  }

  private registerLanguagesAndTokenizers(): void {
    const existing = new Set(monaco.languages.getLanguages().map((lang) => lang.id));
    for (const spec of MONARCH_LANGUAGES) {
      if (!existing.has(spec.id)) {
        monaco.languages.register({
          id: spec.id,
          aliases: [...spec.aliases],
          extensions: [...spec.extensions]
        });
      }
    }
    monaco.languages.setMonarchTokensProvider('json', JSON_MONARCH);
    monaco.languages.setMonarchTokensProvider('markdown', MARKDOWN_MONARCH);
    monaco.languages.setMonarchTokensProvider('yaml', GENERIC_CONFIG_MONARCH);
    monaco.languages.setMonarchTokensProvider('shell', GENERIC_CONFIG_MONARCH);
    monaco.languages.setMonarchTokensProvider('python', TS_JS_MONARCH);
  }

  private retagExistingModels(): void {
    for (const model of monaco.editor.getModels()) {
      this.ensureModelLanguage(model);
    }
  }

  private ensureModelLanguage(model: monaco.editor.ITextModel): void {
    if (model.getLanguageId() !== 'plaintext') {
      return;
    }
    const detected = detectLanguageByPath(model.uri.path);
    if (detected) {
      monaco.editor.setModelLanguage(model, detected);
    }
  }
}
