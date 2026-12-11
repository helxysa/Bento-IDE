import { type FrontendApplicationContribution } from '@theia/core/lib/browser';
import { injectable } from '@theia/core/shared/inversify';
import * as monaco from '@theia/monaco-editor-core';

interface LanguageSpec {
  readonly id: string;
  readonly aliases: ReadonlyArray<string>;
  readonly extensions: ReadonlyArray<string>;
}

const LANGUAGES: ReadonlyArray<LanguageSpec> = [
  { id: 'typescript', aliases: ['TypeScript', 'ts', 'tsx'], extensions: ['.ts', '.tsx', '.mts', '.cts'] },
  { id: 'javascript', aliases: ['JavaScript', 'js', 'jsx'], extensions: ['.js', '.jsx', '.mjs', '.cjs'] },
  { id: 'json', aliases: ['JSON'], extensions: ['.json', '.jsonc'] },
  { id: 'markdown', aliases: ['Markdown', 'md'], extensions: ['.md', '.mdx'] },
  { id: 'css', aliases: ['CSS', 'SCSS'], extensions: ['.css', '.scss'] },
  { id: 'html', aliases: ['HTML'], extensions: ['.html', '.htm'] },
  { id: 'vue', aliases: ['Vue'], extensions: ['.vue'] },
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

const DRACULA_RULES: monaco.editor.ITokenThemeRule[] = [
  { token: 'comment', foreground: '6272a4', fontStyle: 'italic' },
  { token: 'keyword', foreground: 'ff79c6' },
  { token: 'operator', foreground: 'ff79c6' },
  { token: 'type', foreground: '8be9fd', fontStyle: 'italic' },
  { token: 'type.identifier', foreground: '8be9fd' },
  { token: 'key', foreground: '8be9fd' },
  { token: 'annotation', foreground: '50fa7b' },
  { token: 'string', foreground: 'f1fa8c' },
  { token: 'string.escape', foreground: 'ffb86c' },
  { token: 'number', foreground: 'bd93f9' },
  { token: 'constant', foreground: 'bd93f9' },
  { token: 'delimiter.bracket', foreground: 'f8f8f2' },
  { token: 'identifier', foreground: 'f8f8f2' }
];

function detectLanguageByPath(uriPath: string): string | null {
  const lower = uriPath.toLowerCase();
  for (const spec of LANGUAGES) {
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
    this.defineDraculaTheme();
  }

  public onStart(): void {
    this.defineDraculaTheme();
    this.retagExistingModels();
    monaco.editor.onDidCreateModel((model) => {
      this.ensureModelLanguage(model);
    });
  }

  private registerLanguagesAndTokenizers(): void {
    const existing = new Set(monaco.languages.getLanguages().map((lang) => lang.id));
    for (const spec of LANGUAGES) {
      if (!existing.has(spec.id)) {
        monaco.languages.register({
          id: spec.id,
          aliases: [...spec.aliases],
          extensions: [...spec.extensions]
        });
      }
    }
    monaco.languages.setMonarchTokensProvider('typescript', TS_JS_MONARCH);
    monaco.languages.setMonarchTokensProvider('javascript', TS_JS_MONARCH);
    monaco.languages.setMonarchTokensProvider('json', JSON_MONARCH);
    monaco.languages.setMonarchTokensProvider('markdown', MARKDOWN_MONARCH);
    monaco.languages.setMonarchTokensProvider('yaml', GENERIC_CONFIG_MONARCH);
    monaco.languages.setMonarchTokensProvider('shell', GENERIC_CONFIG_MONARCH);
    monaco.languages.setMonarchTokensProvider('css', GENERIC_CONFIG_MONARCH);
    monaco.languages.setMonarchTokensProvider('html', MARKDOWN_MONARCH);
    monaco.languages.setMonarchTokensProvider('vue', MARKDOWN_MONARCH);
    monaco.languages.setMonarchTokensProvider('python', TS_JS_MONARCH);
  }

  private defineDraculaTheme(): void {
    const themeData: monaco.editor.IStandaloneThemeData = {
      base: 'vs-dark',
      inherit: true,
      rules: DRACULA_RULES,
      colors: {
        'editor.background': '#181a1f',
        'editor.foreground': '#f8f8f2',
        'editorLineNumber.foreground': '#6272a4',
        'editorLineNumber.activeForeground': '#f8f8f2',
        'editor.selectionBackground': '#44475a99',
        'editor.lineHighlightBackground': '#21222c90',
        'editorCursor.foreground': '#ff79c6'
      }
    };
    monaco.editor.defineTheme('dark-theia', themeData);
    monaco.editor.defineTheme('bento-dracula', themeData);
    monaco.editor.setTheme('dark-theia');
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
