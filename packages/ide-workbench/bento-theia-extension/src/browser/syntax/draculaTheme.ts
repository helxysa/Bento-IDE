/**
 * Tema Dracula do editor no formato do VS Code (escopos TextMate). Vale para as gramáticas das
 * extensões embutidas (Vue, TS/TSX, HTML, CSS) e para os tokens Monarch que o Bento ainda usa
 * (JSON, Markdown, YAML, shell, Python): o Monaco casa token por prefixo de escopo.
 */

export const BENTO_EDITOR_BACKGROUND = '#181a1f';

interface TokenColor {
  readonly scope: string;
  readonly settings: { readonly foreground: string; readonly fontStyle?: string };
}

const rule = (scope: string, foreground: string, fontStyle?: string): TokenColor =>
  fontStyle ? { scope, settings: { foreground, fontStyle } } : { scope, settings: { foreground } };

const PINK = '#ff79c6';
const CYAN = '#8be9fd';
const GREEN = '#50fa7b';
const YELLOW = '#f1fa8c';
const PURPLE = '#bd93f9';
const ORANGE = '#ffb86c';
const RED = '#ff5555';
const FOREGROUND = '#f8f8f2';
const COMMENT = '#6272a4';

/** Escopos TextMate (gramáticas oficiais). */
const TEXTMATE_COLORS: ReadonlyArray<TokenColor> = [
  rule('comment, punctuation.definition.comment', COMMENT, 'italic'),
  rule('string, punctuation.definition.string', YELLOW),
  rule('string.regexp', RED),
  rule('constant.character.escape', PINK),
  rule('constant.numeric, constant.language, constant.character, constant.other', PURPLE),
  rule('keyword, storage, keyword.operator', PINK),
  rule('storage.type', CYAN, 'italic'),
  rule('entity.name.function, support.function, meta.function-call.generic', GREEN),
  rule('entity.name.type, entity.name.class, support.class, support.type, entity.other.inherited-class', CYAN),
  rule('variable.parameter', ORANGE, 'italic'),
  rule('variable, meta.definition.variable', FOREGROUND),
  rule('variable.language.this, variable.language.super', PURPLE, 'italic'),
  rule('meta.object-literal.key, support.type.property-name', CYAN),
  rule('punctuation.definition.template-expression, punctuation.section.embedded', PINK),
  // HTML, template do Vue e JSX
  rule('entity.name.tag, support.class.component', PINK),
  rule('punctuation.definition.tag', FOREGROUND),
  rule('entity.other.attribute-name', GREEN, 'italic'),
  rule('entity.other.attribute-name.class.css, entity.other.attribute-name.id.css', GREEN),
  rule('punctuation.definition.interpolation, punctuation.definition.block.tag', PINK),
  // CSS
  rule('support.constant.property-value.css, support.constant.color', PURPLE),
  rule('keyword.other.unit', PINK),
  rule('entity.name.tag.css, entity.other.attribute-name.pseudo-class.css', PINK),
  // Markdown
  rule('markup.heading, entity.name.section', PURPLE, 'bold'),
  rule('markup.bold', ORANGE, 'bold'),
  rule('markup.italic', YELLOW, 'italic'),
  rule('markup.inline.raw, markup.fenced_code', GREEN)
];

/** Nomes de token Monarch dos tokenizadores do próprio Bento. */
const MONARCH_COLORS: ReadonlyArray<TokenColor> = [
  rule('number', PURPLE),
  rule('type', CYAN, 'italic'),
  rule('type.identifier, key', CYAN),
  rule('annotation', GREEN),
  rule('operator', PINK),
  rule('identifier, delimiter', FOREGROUND)
];

export const DRACULA_THEME = {
  name: 'Bento Dracula',
  colors: {
    'editor.background': BENTO_EDITOR_BACKGROUND,
    'editor.foreground': FOREGROUND,
    'editorLineNumber.foreground': COMMENT,
    'editorLineNumber.activeForeground': FOREGROUND,
    'editor.selectionBackground': '#44475a99',
    'editor.lineHighlightBackground': '#21222c90',
    'editorCursor.foreground': PINK
  },
  tokenColors: [...TEXTMATE_COLORS, ...MONARCH_COLORS]
} as const;
