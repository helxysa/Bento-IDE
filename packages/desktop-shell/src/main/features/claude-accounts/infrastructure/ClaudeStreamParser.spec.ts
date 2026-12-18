import { describe, expect, it } from 'vitest';
import { ClaudeStreamParser, parseFinalOutput } from './ClaudeStreamParser';
import { describeToolUse, redactSecrets } from './ClaudeToolDescriptions';

const line = (value: unknown): string => JSON.stringify(value);
const toolUse = (id: string, name: string, input: unknown, parent: string | null = null) =>
  line({ type: 'assistant', parent_tool_use_id: parent, message: { content: [{ type: 'tool_use', id, name, input }] } });
const toolResult = (id: string, isError = false) =>
  line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: 'x' }] } });

describe('ClaudeStreamParser', () => {
  it('transforma tool_use/tool_result em atividade e fecha a ação com done ou error', () => {
    const parser = new ClaudeStreamParser('/proj');
    const [read] = parser.push(toolUse('t1', 'Read', { file_path: '/proj/src/a.ts' }));
    expect(read).toMatchObject({ label: 'Lendo', detail: 'src/a.ts', state: 'running', kind: 'tool' });
    expect(parser.push(toolResult('t1'))[0]).toMatchObject({ id: 't1', state: 'done', detail: 'src/a.ts' });
    parser.push(toolUse('t2', 'Bash', { command: 'yarn test' }));
    expect(parser.push(toolResult('t2', true))[0]?.state).toBe('error');
  });

  it('mostra agentes e aninha as ações deles', () => {
    const parser = new ClaudeStreamParser('/proj');
    const [agent] = parser.push(toolUse('ag', 'Task', { description: 'Revisar o diff', subagent_type: 'Explore' }));
    expect(agent).toMatchObject({ kind: 'agent', label: 'Agente', detail: 'Revisar o diff' });
    const [child] = parser.push(toolUse('c1', 'Grep', { pattern: 'TODO' }, 'ag'));
    expect(child).toMatchObject({ label: 'Buscando', parentId: 'ag' });
  });

  it('nunca mostra segredos de comandos', () => {
    const redmine = describeToolUse(
      'Bash',
      { command: "curl -s https://r.example/issues.json -H 'X-Redmine-API-Key: 50ab2d46d5c3e6f9c9e04134936983460234152a'" },
      '/proj'
    );
    expect(redmine.detail).not.toContain('50ab2d46');
    expect(redactSecrets('Authorization: Bearer abc.def.ghi')).not.toContain('abc.def');
    expect(redactSecrets('export TOKEN=segredo123')).toBe('export TOKEN=***');
    expect(redactSecrets('ls src/features')).toBe('ls src/features');
  });

  it('ignora linhas que não são JSON e usa o evento result como resposta final', () => {
    const parser = new ClaudeStreamParser('/proj');
    expect(parser.push('lixo')).toEqual([]);
    parser.push(line({ type: 'assistant', message: { content: [{ type: 'text', text: 'rascunho' }] } }));
    parser.push(line({ type: 'result', is_error: false, result: 'resposta final' }));
    expect(parser.finish()).toEqual({ text: 'resposta final', isError: false });
  });

  it('result vazio (turno terminou numa ferramenta) usa o texto que o Claude escreveu antes', () => {
    const parser = new ClaudeStreamParser('/proj');
    parser.push(line({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'text', text: 'Achei 3 chamados.' }] } }));
    parser.push(toolUse('t1', 'Bash', { command: 'ls' }));
    parser.push(toolResult('t1'));
    parser.push(line({ type: 'assistant', parent_tool_use_id: 'ag', message: { content: [{ type: 'text', text: 'texto de subagente' }] } }));
    parser.push(line({ type: 'result', is_error: false, result: '' }));
    expect(parser.finish()).toEqual({ text: 'Achei 3 chamados.', isError: false });
  });

  it('saída que não é stream-json (texto puro) devolve null para cair no stdout', () => {
    expect(parseFinalOutput('apenas texto', '/proj')).toBeNull();
    expect(parseFinalOutput([line({ type: 'result', is_error: true, result: 'falhou' })].join('\n'), '/proj')).toEqual({
      text: 'falhou',
      isError: true
    });
  });

  it('mostra as etapas mesmo sem ferramenta: hooks, init, aguardando modelo, raciocínio e fecha ao responder', () => {
    const parser = new ClaudeStreamParser('/proj');
    const sys = (subtype: string, extra: object = {}) => line({ type: 'system', subtype, ...extra });
    expect(parser.push(sys('hook_started', { hook_id: 'h1' }))[0]).toMatchObject({ id: 'hooks', detail: '0/1', state: 'running', kind: 'status' });
    expect(parser.push(sys('hook_response', { hook_id: 'h1' }))[0]).toMatchObject({ detail: '1/1', state: 'done' });
    expect(parser.push(sys('init', { model: 'claude-sonnet-5-5', permissionMode: 'auto' }))[0]).toMatchObject({
      id: 'start',
      detail: 'claude-sonnet-5-5 · auto'
    });
    expect(parser.push(sys('status', { status: 'requesting' }))[0]).toMatchObject({ label: 'Aguardando o modelo', state: 'running' });
    expect(parser.push(sys('thinking_tokens', { estimated_tokens: 258 }))[0]).toMatchObject({ label: 'Raciocinando', detail: '~258 tokens' });
    const closed = parser.push(line({ type: 'assistant', message: { content: [{ type: 'text', text: 'oi' }] } }));
    expect(closed.map((item) => item.state)).toEqual(['done', 'done']);
  });

  it('usa os eventos parciais para mostrar escrevendo/raciocinando e ignora os de subagentes', () => {
    const parser = new ClaudeStreamParser('/proj');
    const part = (type: string, extra: object = {}, parent = '') =>
      line({ type: 'stream_event', parent_tool_use_id: parent, event: { type, ...extra } });
    parser.push(line({ type: 'system', subtype: 'status', status: 'requesting' }));
    const [closeModel, writing] = parser.push(part('content_block_start', { content_block: { type: 'text' } }));
    expect(closeModel).toMatchObject({ label: 'Aguardando o modelo', state: 'done' });
    expect(writing).toMatchObject({ label: 'Escrevendo resposta', state: 'running', kind: 'status' });
    expect(parser.push(part('content_block_start', { content_block: { type: 'thinking' } }, 'ag'))).toEqual([]);
    expect(parser.push(part('content_block_stop'))[0]).toMatchObject({ label: 'Escrevendo resposta', state: 'done' });
    const [prep] = parser.push(part('content_block_start', { content_block: { type: 'tool_use', name: 'Bash' } }));
    expect(prep).toMatchObject({ label: 'Preparando ação', detail: 'Bash' });
  });
});
