import { type ChatActivity } from '../../../../shared/contracts/chat-ipc';

/** Texto legível das ações do Claude Code (ferramentas) e remoção de segredos; puro, sem estado. */

export type Json = Record<string, unknown>;

const SECRET_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(bearer|basic)\s+[^\s"']+/gi, '$1 ***'],
  [/(api[-_ ]?key|token|authorization|password|passwd|secret|bearer)(["'\s:=]+)([^\s"'&]+)/gi, '$1$2***'],
  [/\bsk-[A-Za-z0-9_-]{16,}\b/g, '***'],
  [/\b[a-f0-9]{32,}\b/gi, '***']
];

export function redactSecrets(text: string): string {
  return SECRET_PATTERNS.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
}

function shorten(text: string, max = 110): string {
  const firstLine = (text.split('\n')[0] ?? '').trim();
  return firstLine.length > max ? `${firstLine.slice(0, max - 1)}…` : firstLine;
}

export function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function relativeTo(cwd: string, filePath: string): string {
  const prefix = cwd.endsWith('/') ? cwd : `${cwd}/`;
  return filePath.startsWith(prefix) ? filePath.slice(prefix.length) : filePath;
}

export interface Described {
  readonly kind: ChatActivity['kind'];
  readonly label: string;
  readonly detail: string;
}

export function describeToolUse(name: string, input: Json, cwd: string): Described {
  const file = relativeTo(cwd, str(input['file_path']) || str(input['notebook_path']));
  const byName: Record<string, () => Described> = {
    Read: () => ({ kind: 'tool', label: 'Lendo', detail: file }),
    Edit: () => ({ kind: 'tool', label: 'Editando', detail: file }),
    MultiEdit: () => ({ kind: 'tool', label: 'Editando', detail: file }),
    NotebookEdit: () => ({ kind: 'tool', label: 'Editando', detail: file }),
    Write: () => ({ kind: 'tool', label: 'Criando', detail: file }),
    Bash: () => ({
      kind: 'tool',
      label: 'Executando',
      detail: redactSecrets(shorten(str(input['command'])))
    }),
    Grep: () => ({ kind: 'tool', label: 'Buscando', detail: shorten(str(input['pattern'])) }),
    Glob: () => ({ kind: 'tool', label: 'Listando', detail: shorten(str(input['pattern'])) }),
    WebFetch: () => ({ kind: 'tool', label: 'Acessando', detail: redactSecrets(shorten(str(input['url']))) }),
    WebSearch: () => ({ kind: 'tool', label: 'Pesquisando', detail: shorten(str(input['query'])) }),
    TodoWrite: () => ({ kind: 'tool', label: 'Planejando', detail: '' }),
    Skill: () => ({ kind: 'tool', label: 'Skill', detail: shorten(str(input['skill']) || str(input['name'])) }),
    Task: () => agent(input),
    Agent: () => agent(input)
  };
  const describe = byName[name];
  if (describe) {
    return describe();
  }
  const isConnector = name.startsWith('mcp__');
  return { kind: 'tool', label: isConnector ? 'Conector' : name, detail: isConnector ? name.replace(/^mcp__/, '') : '' };
}

function agent(input: Json): Described {
  const detail = str(input['description']) || str(input['subagent_type']) || str(input['prompt']);
  return { kind: 'agent', label: 'Agente', detail: shorten(detail) };
}

export function asObject(value: unknown): Json {
  return typeof value === 'object' && value !== null ? (value as Json) : {};
}
