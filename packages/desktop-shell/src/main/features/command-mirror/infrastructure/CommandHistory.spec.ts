import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandHistory, type CommandRecord } from './CommandHistory';

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-history-'));
});

afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const RECORD: CommandRecord = { startedAt: 1000, command: 'npm test', cwd: '/proj', status: 'ok', exitCode: 0, durationMs: 1200 };

function history(options: { readonly maxOutputBytes?: number; readonly maxTabBytes?: number } = {}): CommandHistory {
  const secrets: Record<string, string> = { SENHA_QA: 'hunter2-qa' };
  const scrub = async (_tabId: string, text: string) =>
    Object.entries(secrets).reduce((out, [key, value]) => out.split(value).join(`<segredo:${key}>`), text);
  return new CommandHistory({ root: path.join(root, 'command-history'), scrub, ...options });
}

describe('CommandHistory', () => {
  it('grava lista e saída (0600, pasta 0700) e devolve do mais novo para o mais antigo', async () => {
    const store = history();
    await store.record('tab-1', RECORD, 'passou\n');
    await store.record('tab-1', { ...RECORD, command: 'npm run build', status: 'erro', exitCode: 2 }, 'falhou\n');
    const entries = await store.list('tab-1');

    expect(entries.map((entry) => entry.command)).toEqual(['npm run build', 'npm test']);
    expect(entries[0]).toMatchObject({ status: 'erro', exitCode: 2, truncated: false });
    expect(await store.output('tab-1', entries[1]?.id ?? '')).toBe('passou\n');
    const dir = path.join(root, 'command-history', 'tab-1');
    expect(fs.statSync(dir).mode & 0o777).toBe(0o700);
    for (const name of fs.readdirSync(dir)) {
      expect(fs.statSync(path.join(dir, name)).mode & 0o777).toBe(0o600);
    }
  });

  it('guarda só o fim da saída grande e marca como cortada', async () => {
    const store = history({ maxOutputBytes: 10 });
    await store.record('tab-1', RECORD, 'começo-longo-0123456789');
    const [entry] = await store.list('tab-1');
    expect(entry?.truncated).toBe(true);
    expect(await store.output('tab-1', entry?.id ?? '')).toBe('0123456789');
  });

  it('acima do limite da aba, o comando mais antigo sai primeiro', async () => {
    const store = history({ maxTabBytes: 25 });
    for (const n of [1, 2, 3]) {
      await store.record('tab-1', { ...RECORD, command: `cmd ${n}` }, 'x'.repeat(10));
    }
    const entries = await store.list('tab-1');
    expect(entries.map((entry) => entry.command)).toEqual(['cmd 3', 'cmd 2']);
    expect(fs.readdirSync(path.join(root, 'command-history', 'tab-1')).filter((name) => name.endsWith('.log'))).toHaveLength(2);
  });

  it('troca segredos da aba no comando e na saída antes de gravar', async () => {
    const store = history();
    await store.record('tab-1', { ...RECORD, command: 'login --senha hunter2-qa' }, 'usando hunter2-qa\n');
    const [entry] = await store.list('tab-1');
    expect(entry?.command).toBe('login --senha <segredo:SENHA_QA>');
    expect(await store.output('tab-1', entry?.id ?? '')).toBe('usando <segredo:SENHA_QA>\n');
    const raw = fs.readdirSync(path.join(root, 'command-history', 'tab-1')).map((name) => fs.readFileSync(path.join(root, 'command-history', 'tab-1', name), 'utf8'));
    expect(raw.join('')).not.toContain('hunter2-qa');
  });

  it('fechar a aba apaga o histórico; na abertura sai o de abas que não existem mais', async () => {
    const store = history();
    for (const tab of ['tab-1', 'tab-2', 'tab-3']) {
      await store.record(tab, RECORD, 'ok\n');
    }
    await store.remove('tab-1');
    expect(await store.list('tab-1')).toEqual([]);
    expect(await store.pruneExcept(new Set(['tab-2']))).toBe(1);
    expect(fs.readdirSync(path.join(root, 'command-history'))).toEqual(['tab-2']);
  });

  it('id de aba ou de comando fora do formato não lê nem grava fora da pasta', async () => {
    const store = history();
    await store.record('../fora', RECORD, 'x');
    expect(fs.existsSync(path.join(root, 'fora'))).toBe(false);
    expect(await store.list('../fora')).toEqual([]);
    await store.record('tab-1', RECORD, 'x');
    expect(await store.output('tab-1', '../../comandos')).toBeNull();
  });
});
