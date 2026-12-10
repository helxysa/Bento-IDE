import { type ChatActivity } from '../../../../shared/contracts/chat-ipc';

/**
 * Lê o `--output-format stream-json` do Claude Code (eventos que ele já emite) e transforma em
 * atividade legível. É só parsing local: não consome token e não chama modelo nenhum.
 */

type Json = Record<string, unknown>;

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

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function relativeTo(cwd: string, filePath: string): string {
  const prefix = cwd.endsWith('/') ? cwd : `${cwd}/`;
  return filePath.startsWith(prefix) ? filePath.slice(prefix.length) : filePath;
}

interface Described {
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

function asObject(value: unknown): Json {
  return typeof value === 'object' && value !== null ? (value as Json) : {};
}

const STREAM_PHASES: Record<string, readonly [string, string]> = {
  thinking: ['thinking', 'Raciocinando'],
  text: ['writing', 'Escrevendo resposta'],
  tool_use: ['prep', 'Preparando ação']
};

function blocks(event: Json): ReadonlyArray<Json> {
  const message = event['message'];
  const content = typeof message === 'object' && message !== null ? (message as Json)['content'] : null;
  return Array.isArray(content) ? (content as ReadonlyArray<Json>) : [];
}

export interface StreamOutcome {
  readonly text: string;
  readonly isError: boolean;
}

export class ClaudeStreamParser {
  private readonly known = new Map<string, ChatActivity>();
  private outcome: StreamOutcome | null = null;
  /** Blocos de texto do agente principal ao longo do turno (o `result` só traz o da última mensagem). */
  private readonly texts: string[] = [];
  private hooksStarted = 0;
  private hooksEnded = 0;
  private modelRound = 0;

  public constructor(private readonly cwd: string) {}

  /** Processa uma linha do stream e devolve as atividades novas ou atualizadas. */
  public push(line: string): ReadonlyArray<ChatActivity> {
    const event = this.parse(line);
    if (!event) {
      return [];
    }
    const type = str(event['type']);
    if (type === 'result') {
      this.outcome = { text: str(event['result']), isError: event['is_error'] === true };
      return this.closeStatuses();
    }
    if (type === 'assistant') {
      return [...this.closeStatuses(), ...this.onAssistant(event)];
    }
    if (type === 'system') {
      return this.onSystem(event);
    }
    if (type === 'stream_event') {
      return this.onStreamEvent(event);
    }
    return type === 'user' ? this.onToolResults(event) : [];
  }

  private setStatus(id: string, label: string, detail: string, state: ChatActivity['state']): ChatActivity {
    const activity: ChatActivity = { id, kind: 'status', label, detail, state, parentId: null };
    this.known.set(id, activity);
    return activity;
  }

  /** Eventos parciais da resposta do modelo: dizem o que ele está fazendo agora (raciocinar, escrever...). */
  private onStreamEvent(event: Json): ReadonlyArray<ChatActivity> {
    if (str(event['parent_tool_use_id']) !== '') {
      return []; // ações internas de subagentes não trocam a etapa do agente principal
    }
    const inner = asObject(event['event']);
    const kind = str(inner['type']);
    if (kind === 'content_block_stop' || kind === 'message_stop') {
      return this.closeStatuses();
    }
    const block = asObject(inner['content_block']);
    const phase = kind === 'content_block_start' ? STREAM_PHASES[str(block['type'])] : undefined;
    if (!phase) {
      return [];
    }
    const detail = str(block['type']) === 'tool_use' ? str(block['name']) : '';
    return [...this.closeStatuses(), this.setStatus(`${phase[0]}-${this.modelRound}`, phase[1], detail, 'running')];
  }

  private onHook(started: boolean): ChatActivity {
    this.hooksStarted += started ? 1 : 0;
    this.hooksEnded += started ? 0 : 1;
    const state = this.hooksEnded < this.hooksStarted ? 'running' : 'done';
    return this.setStatus('hooks', 'Hooks de sessão', `${this.hooksEnded}/${this.hooksStarted}`, state);
  }

  private onSystem(event: Json): ReadonlyArray<ChatActivity> {
    const subtype = str(event['subtype']);
    if (subtype === 'hook_started' || subtype === 'hook_response') {
      return [this.onHook(subtype === 'hook_started')];
    }
    if (subtype === 'init') {
      const detail = [str(event['model']), str(event['permissionMode'])].filter(Boolean).join(' · ');
      return [this.setStatus('start', 'Claude Code pronto', detail, 'done')];
    }
    if (subtype === 'status' && str(event['status']) === 'requesting') {
      this.modelRound += 1;
      return [this.setStatus(`model-${this.modelRound}`, 'Aguardando o modelo', '', 'running')];
    }
    if (subtype === 'thinking_tokens') {
      return [this.setStatus(`thinking-${this.modelRound}`, 'Raciocinando', `~${String(event['estimated_tokens'] ?? '')} tokens`, 'running')];
    }
    return [];
  }

  /** Etapas de status ainda abertas terminam quando o modelo responde algo (ação, texto ou resultado). */
  private closeStatuses(): ReadonlyArray<ChatActivity> {
    const closed: ChatActivity[] = [];
    for (const item of this.known.values()) {
      if (item.kind === 'status' && item.state === 'running') {
        closed.push(this.setStatus(item.id, item.label, item.detail, 'done'));
      }
    }
    return closed;
  }

  /** Resposta final: o evento `result`, ou o último texto do assistente. null = não era stream-json. */
  public finish(): StreamOutcome | null {
    const turnText = this.texts.join('\n\n');
    if (this.outcome) {
      // `result` vazio acontece quando o turno termina numa ferramenta (ex.: Agent, Edit) sem texto novo:
      // o que o Claude escreveu antes continua valendo.
      if (this.outcome.text.trim().length === 0 && !this.outcome.isError && turnText.length > 0) {
        return { text: turnText, isError: false };
      }
      return this.outcome;
    }
    return turnText.length > 0 ? { text: turnText, isError: false } : null;
  }

  private parse(line: string): Json | null {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) {
      return null;
    }
    try {
      const value: unknown = JSON.parse(trimmed);
      return typeof value === 'object' && value !== null ? (value as Json) : null;
    } catch {
      return null;
    }
  }

  private onAssistant(event: Json): ReadonlyArray<ChatActivity> {
    const parentId = str(event['parent_tool_use_id']) || null;
    const created: ChatActivity[] = [];
    for (const block of blocks(event)) {
      if (block['type'] === 'text' && parentId === null) {
        const text = str(block['text']).trim();
        if (text.length > 0) {
          this.texts.push(text);
        }
      }
      if (block['type'] === 'tool_use') {
        const input = typeof block['input'] === 'object' && block['input'] !== null ? (block['input'] as Json) : {};
        const described = describeToolUse(str(block['name']), input, this.cwd);
        const activity: ChatActivity = { id: str(block['id']), ...described, state: 'running', parentId };
        this.known.set(activity.id, activity);
        created.push(activity);
      }
    }
    return created;
  }

  private onToolResults(event: Json): ReadonlyArray<ChatActivity> {
    const updated: ChatActivity[] = [];
    for (const block of blocks(event)) {
      const current = block['type'] === 'tool_result' ? this.known.get(str(block['tool_use_id'])) : undefined;
      if (current) {
        const next: ChatActivity = { ...current, state: block['is_error'] === true ? 'error' : 'done' };
        this.known.set(next.id, next);
        updated.push(next);
      }
    }
    return updated;
  }
}

/** Interpreta a saída completa (usado quando o stream não foi lido linha a linha). */
export function parseFinalOutput(stdout: string, cwd: string): StreamOutcome | null {
  const parser = new ClaudeStreamParser(cwd);
  stdout.split('\n').forEach((line) => parser.push(line));
  return parser.finish();
}

/** Texto final a mostrar no chat; lança se o Claude Code terminou com erro. */
export function resolveReply(parser: ClaudeStreamParser, stdout: string, cwd: string): string {
  const outcome = parser.finish() ?? parseFinalOutput(stdout, cwd);
  if (outcome?.isError) {
    throw new Error(outcome.text || 'O Claude Code terminou com erro.');
  }
  const reply = (outcome?.text ?? stdout).trim();
  return reply.length > 0 ? reply : 'Concluído (sem saída de texto do Claude Code).';
}
