import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { parsePanePids, parseProcessRows, ProcTabMemoryAdapter, sumTreeRss } from './ProcTabMemoryAdapter';

const execFileAsync = promisify(execFile);
const TMUX = '/usr/bin/tmux';

describe('parsers de processos', () => {
  it('lê o ps (rss em KiB) e soma cada árvore uma vez só', () => {
    const rows = parseProcessRows('  10     1  1000 tmux: server\n  11    10   500 fish\n  12    11   250 claude\n  20     1  999 outro\nlixo\n');
    expect(rows[0]).toEqual({ pid: 10, ppid: 1, rssBytes: 1000 * 1024, comm: 'tmux: server' });
    expect(sumTreeRss(rows, [11])).toBe(750 * 1024);
    expect(sumTreeRss(rows, [11, 12, 404])).toBe(750 * 1024);
  });

  it('lê os panes por sessão', () => {
    expect([...parsePanePids('a\t10\na\t11\nb_claude\t12\n\nruim\n')]).toEqual([
      ['a', [10, 11]],
      ['b_claude', [12]]
    ]);
  });
});

// Fluxo real, sem janela: sessão tmux num socket temporário rodando um `sleep`.
describe.skipIf(!fs.existsSync(TMUX))('ProcTabMemoryAdapter com tmux real', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-mem-'));
  const socket = path.join(dir, 'tmux.sock');
  afterAll(async () => {
    await execFileAsync(TMUX, ['-S', socket, 'kill-server']).catch(() => undefined);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('soma a RAM das sessões da aba e dá zero para aba sem sessão', async () => {
    await execFileAsync(TMUX, ['-S', socket, 'new-session', '-d', '-s', 'bento_t_1', 'sleep 30']);
    const adapter = new ProcTabMemoryAdapter(socket, path.join(dir, 'browser'));
    const memory = await adapter.memoryOfTabs([
      { tabId: 't1', sessionNames: ['bento_t_1', 'bento_t_1_claude'] },
      { tabId: 't2', sessionNames: ['bento_t_2'] }
    ]);
    expect(memory.get('t1')).toBeGreaterThan(0);
    expect(memory.get('t2')).toBe(0);
  });
});
