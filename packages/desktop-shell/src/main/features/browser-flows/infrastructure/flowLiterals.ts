import { MIN_SECRET_CHARS, type Secrets } from './flowSecrets';

/** Texto JS entre aspas simples, duplas ou crase (o código que o Playwright MCP grava é simples). */
const LITERAL = /'(?:[^'\\\n]|\\[\s\S])*'|"(?:[^"\\\n]|\\[\s\S])*"|`(?:[^`\\]|\\[\s\S])*`/g;
const ESCAPE = /\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|\r\n|[\s\S])/g;
const SIMPLE: Readonly<Record<string, string>> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', '0': '\0', '\n': '', '\r\n': '' };
const INTERPOLATION = /(?:^|[^\\])(?:\\\\)*\$\{/;

export const PARAM_NAME = /^[a-z][a-z0-9_]{0,31}$/;

function unescapeOne(escape: string): string {
  if (/^u\{|^u|^x/.test(escape) && escape.length > 1) {
    return String.fromCodePoint(parseInt(escape.replace(/^u\{?|^x|\}$/g, ''), 16));
  }
  return SIMPLE[escape] ?? escape;
}

/** Valor de um literal de texto; `null` para template com `${...}` (não é um valor fixo). */
export function decodeLiteral(literal: string): string | null {
  const body = literal.slice(1, -1);
  if (literal.startsWith('`') && INTERPOLATION.test(body)) {
    return null;
  }
  return body.replace(ESCAPE, (_match, escape: string) => unescapeOne(escape));
}

export interface Parameterized {
  readonly code: string;
  /** Expressões usadas (`params.email`, `secrets.SENHA`). */
  readonly used: ReadonlySet<string>;
}

/** Troca cada literal cujo valor bate com um da tabela pela expressão (ex.: `'a@b.c'` → `params.email`). */
export function replaceLiterals(code: string, table: ReadonlyMap<string, string>): Parameterized {
  const used = new Set<string>();
  const replaced = code.replace(LITERAL, (literal) => {
    const value = decodeLiteral(literal);
    const expression = value === null ? undefined : table.get(value);
    if (expression === undefined) {
      return literal;
    }
    used.add(expression);
    return expression;
  });
  return { code: replaced, used };
}

/** Tabela valor → expressão: segredos vencem parâmetros (o valor nunca fica no arquivo). */
export function substitutionTable(params: Readonly<Record<string, string>>, secrets: Secrets): Map<string, string> {
  const table = new Map<string, string>();
  Object.entries(params).forEach(([name, value]) => table.set(value, `params.${name}`));
  Object.entries(secrets).forEach(([key, value]) => table.set(value, `secrets.${key}`));
  return table;
}

/** Chave de um segredo que ainda aparece no código (dentro de um texto maior, por exemplo). */
export function leakedSecret(source: string, secrets: Secrets): string | null {
  const leaked = Object.entries(secrets).find(
    ([, value]) => value.length >= MIN_SECRET_CHARS && (source.includes(value) || source.includes(JSON.stringify(value).slice(1, -1)))
  );
  return leaked ? leaked[0] : null;
}

/** Nomes que o fluxo usa: `params.x` e `secrets.X`. */
export function referencedNames(source: string): { params: string[]; secrets: string[] } {
  const params = new Set([...source.matchAll(/\bparams\.([a-z][a-z0-9_]*)/g)].map((match) => match[1] ?? ''));
  const secrets = new Set([...source.matchAll(/\bsecrets\.([A-Z][A-Z0-9_]*)/g)].map((match) => match[1] ?? ''));
  return { params: [...params], secrets: [...secrets] };
}
