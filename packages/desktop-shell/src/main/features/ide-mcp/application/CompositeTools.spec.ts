import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { handleRpcMessage } from './McpProtocol';
import { type LocalAppGateway, type ToolContext } from './ToolTypes';

/** Ferramentas que fazem várias etapas numa chamada (menos idas e voltas do Claude). */
let root: string;
let responses: Record<string, unknown> = {};
const opened: string[] = [];
const gifs: string[] = [];
const flows: Array<{ title: string; steps: Array<{ label: string }> }> = [];

function context(localApp?: LocalAppGateway): ToolContext {
  return {
    tabId: 't',
    workspaceDirectory: root,
    projectDirectory: root,
    bridge: { call: async (_tab, method) => responses[method] ?? null },
    fileOrigin: { describe: async () => 'x' },
    resources: { forTab: () => Promise.reject(new Error('sem recursos')) },
    recordings: {
      toGif: async (video, output) => {
        gifs.push(`${video} -> ${output}`);
        return { frames: 4, bytes: 99 };
      },
      addFlow: async (_tabId, diagram) => {
        flows.push(diagram as unknown as (typeof flows)[number]);
        return { workspaceId: 'w', elements: 9 };
      }
    },
    settleMs: 0,
    ...(localApp ? { localApp } : {})
  };
}

async function tool(name: string, args: unknown, ctx = context()): Promise<{ json: Record<string, unknown>; text: string; isError: boolean }> {
  const reply = await handleRpcMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, ctx);
  const result = (reply as { result: { content: Array<{ text: string }>; isError?: boolean } }).result;
  const text = result.content[0]!.text;
  return { text, isError: result.isError === true, json: result.isError ? {} : (JSON.parse(text) as Record<string, unknown>) };
}

beforeAll(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bento-composite-')));
  fs.writeFileSync(path.join(root, 'a.ts'), 'const a = 1;\n');
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('open_local_app', () => {
  const gateway: LocalAppGateway = {
    open: async (_tab, url) => {
      opened.push(url);
      return url.includes(':3000') ? { reachable: true, status: 200 } : { reachable: false, status: null };
    }
  };

  it('servidor de pé: abre; fora do ar: avisa sem abrir', async () => {
    expect((await tool('open_local_app', { port: 3000, path: '/login' }, context(gateway))).json).toEqual({ opened: 'http://localhost:3000/login', status: 200 });
    expect((await tool('open_local_app', { port: 5173 }, context(gateway))).json).toMatchObject({ opened: null });
  });

  it('só localhost: caminho tem de começar com /, sem host; sem navegador, erro claro', async () => {
    expect((await tool('open_local_app', { port: 3000, path: '@evil.com/' }, context(gateway))).isError).toBe(true);
    expect((await tool('open_local_app', { port: 3000, host: 'evil.com' }, context(gateway))).isError).toBe(true);
    expect((await tool('open_local_app', { port: 3000 })).text).toContain('desligado');
  });
});

describe('apply_edit aprovado traz os problemas do arquivo', () => {
  it('só erros e avisos do arquivo editado', async () => {
    responses = {
      startEdit: { id: 'e1' },
      awaitEdit: { status: 'applied' },
      getDiagnostics: [
        { path: path.join(root, 'a.ts'), severity: 'error', message: 'falta ;', line: 1, column: 5 },
        { path: path.join(root, 'a.ts'), severity: 'hint', message: 'dica', line: 1, column: 1 },
        { path: path.join(root, 'b.ts'), severity: 'error', message: 'outro arquivo', line: 2, column: 1 }
      ]
    };
    const result = await tool('apply_edit', { path: 'a.ts', edits: [{ old_text: 'a = 1', new_text: 'a = 2' }] });
    expect(result.json).toEqual({ applied: true, problems: [{ severity: 'error', message: 'falta ;', line: 1, column: 5 }] });
  });
});

describe('get_workspace_context', () => {
  it('cursor e seleção vêm junto, sem outra chamada', async () => {
    const position = { line: 1, column: 7 };
    responses = {
      getActiveEditor: { path: path.join(root, 'a.ts'), languageId: 'typescript', line: 1, column: 7, selectionStart: position, selectionEnd: position },
      getOpenFiles: [],
      getDiagnostics: [],
      getSelection: { path: path.join(root, 'a.ts'), start: { line: 1, column: 7 }, end: { line: 1, column: 12 }, text: 'a = 1' }
    };
    const { json } = await tool('get_workspace_context', {});
    expect(json).toMatchObject({ activeFile: 'a.ts', cursor: { line: 1, column: 7 }, selection: { path: 'a.ts', text: 'a = 1' } });
  });
});

describe('finish_recording', () => {
  it('pega o vídeo mais novo, gera o GIF e desenha os passos de texto no quadro', async () => {
    const dir = path.join(root, '.bento', 'gravacoes');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'velho.webm'), 'v');
    fs.utimesSync(path.join(dir, 'velho.webm'), new Date(2020, 1, 1), new Date(2020, 1, 1));
    fs.writeFileSync(path.join(dir, 'novo.webm'), 'n');
    const { json } = await tool('finish_recording', { title: 'Login', steps: ['Entrar', 'Painel'] });
    expect(json).toMatchObject({ video: path.join('.bento', 'gravacoes', 'novo.webm'), gif: '.bento/gravacoes/novo.gif', elements: 9 });
    expect(gifs.at(-1)).toContain('novo.webm');
    expect(flows.at(-1)?.steps.map((step) => step.label)).toEqual(['Entrar', 'Painel']);
  });

  it('sem steps só gera o GIF; sem vídeo, erro claro', async () => {
    const before = flows.length;
    expect((await tool('finish_recording', { title: 'Só GIF' })).json).not.toHaveProperty('board');
    expect(flows).toHaveLength(before);
    fs.rmSync(path.join(root, '.bento'), { recursive: true });
    expect((await tool('finish_recording', { title: 'x' })).text).toContain('Nenhum vídeo');
  });
});
