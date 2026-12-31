import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { looseProcesses, parsePanePids, parseProcessRows, ProcTabMemoryAdapter, sumTreeRss, tabMemoryOf } from './ProcTabMemoryAdapter';

const execFileAsync = promisify(execFile);
const TMUX = '/usr/bin/tmux';

describe('parsers de processos', () => {
  it('lê o ps (rss em KiB) e soma cada árvore uma vez só', () => {
    const rows = parseProcessRows('  10     1  1000 tmux: server\n  11    10   500 fish\n  12    11   250 claude\n  20     1  999 outro\nlixo\n');
    expect(rows[0]).toEqual({ pid: 10, ppid: 1, rssBytes: 1000 * 1024, comm: 'tmux: server' });
    expect(sumTreeRss(rows, [11])).toBe(750 * 1024);
    expect(sumTreeRss(rows, [11, 12, 404])).toBe(750 * 1024);
    const seen = new Set<number>();
    expect(sumTreeRss(rows, [12], seen)).toBe(250 * 1024);
    expect(sumTreeRss(rows, [11], seen)).toBe(500 * 1024);
  });

  it('lê os panes por sessão', () => {
    expect([...parsePanePids('a\t10\na\t11\nb_claude\t12\n\nruim\n')]).toEqual([
      ['a', [10, 11]],
      ['b_claude', [12]]
    ]);
  });
});

describe('memória dos processos soltos da aba', () => {
  const row = (pid: number, ppid: number) => ({ pid, ppid, rssBytes: 1, comm: 'node' });
  const tab = (index: number) => ({ tabId: `t${index}`, tabSessionName: `bento_${index}` });

  it('solto marcado entra uma vez só, com os filhos; filho de pane não repete', () => {
    const rows = [row(10, 1), row(11, 10), row(20, 1), row(21, 20)];
    const panes = new Map([['bento_0', [10]]]);
    expect(looseProcesses(rows, panes, new Map()).map((item) => item.pid)).toEqual([20, 21]);
    const marks = new Map([[20, 'bento_0'], [21, 'bento_0']]);
    const memory = tabMemoryOf(tab(0), rows, { panes, browsers: [], marks });
    expect(memory).toMatchObject({ terminal: 2, detached: 2, total: 4 });
  });

  it('separa o que o Claude roda do processo dele; sem reconhecer o claude, não separa', () => {
    const rows = [row(10, 1), { ...row(11, 10), comm: 'claude' }, row(12, 11), row(13, 12)];
    const panes = new Map([['bento_0_claude', [10]]]);
    expect(tabMemoryOf(tab(0), rows, { panes, browsers: [], marks: new Map() })).toMatchObject({ claude: 4, claudeTools: 3 });
    expect(tabMemoryOf(tab(0), [row(10, 1), row(11, 10)], { panes, browsers: [], marks: new Map() })).toMatchObject({ claude: 2, claudeTools: 0 });
  });

  it('um Bento aberto pelo terminal da aba não conta como solto', () => {
    const rows = [row(20, 1), row(30, 1), row(31, 30), row(32, 31)];
    expect(looseProcesses(rows, new Map(), new Map(), 31).map((item) => item.pid)).toEqual([20, 30]);
  });

  it('servidor religado (bentosrv_) conta como solto da aba dona', () => {
    expect(looseProcesses([row(40, 1), row(41, 40)], new Map([['bentosrv_ab', [40]]]), new Map(), 999).map((item) => item.pid)).toEqual([40, 41]);
  });

  it('20 abas e 600 processos em menos de 50 ms (R70)', () => {
    const rows = Array.from({ length: 600 }, (_, index) => row(index + 2, index < 40 ? 1 : (index % 40) + 2));
    const panes = new Map<string, number[]>(Array.from({ length: 20 }, (_, index) => [`bento_${index}`, [index + 2]]));
    const started = performance.now();
    const marks = new Map(looseProcesses(rows, panes, new Map()).map((item) => [item.pid, `bento_${item.pid % 20}`]));
    for (let index = 0; index < 20; index += 1) {
      tabMemoryOf(tab(index), rows, { panes, browsers: [], marks });
    }
    expect(performance.now() - started).toBeLessThan(50);
  });
});

// Fluxo real, sem janela: sessão tmux num socket temporário rodando um `sleep`.
describe.skipIf(!fs.existsSync(TMUX))('ProcTabMemoryAdapter com tmux real', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-mem-'));
  const socket = path.join(fs.realpathSync(dir), 'tmux.sock');
  afterAll(async () => {
    await execFileAsync(TMUX, ['-S', socket, 'kill-server']).catch(() => undefined);
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it('soma a RAM por parte (terminal, Claude, terminais de comando) e dá zero para aba sem sessão', async () => {
    const tmux = (name: string, command: string) => execFileAsync(TMUX, ['-S', socket, 'new-session', '-d', '-s', name, command]);
    await execFileAsync(TMUX, ['-S', socket, 'new-session', '-d', '-s', 'bento_t_1', '-e', 'BENTO_TAB_SESSION=bento_t_1', 'setsid -f sleep 20; sleep 30']);
    await tmux('bento_t_1_claude', 'sleep 31');
    await tmux('bento_t_1_cmd1', 'sleep 32');
    await tmux('bento_t_1_cmd2', 'sleep 33');
    // Caminho com link simbólico: o `TMUX` do processo traz o caminho resolvido.
    const linked = path.join(dir, 'link');
    fs.symlinkSync(fs.realpathSync(dir), linked);
    const adapter = new ProcTabMemoryAdapter(path.join(linked, 'tmux.sock'), path.join(dir, 'browser'));
    const memory = await adapter.memoryOfTabs([
      { tabId: 't1', tabSessionName: 'bento_t_1' },
      { tabId: 't2', tabSessionName: 'bento_t_2' }
    ]);
    const t1 = memory.get('t1') ?? { terminal: 0, claude: 0, commandTerminals: 0, commandTerminalCount: 0, browser: 0, detached: 0, total: -1 };
    expect([t1.terminal, t1.claude, t1.commandTerminals].every((bytes) => bytes > 0)).toBe(true);
    expect(t1.commandTerminalCount).toBe(2);
    expect(t1.detached).toBeGreaterThan(0);
    expect(t1.total).toBe(t1.terminal + t1.claude + t1.commandTerminals + t1.browser + t1.detached);
    expect(memory.get('t2')?.total).toBe(0);
  });
});

describe('memória com pids contados em outra linha', () => {
  const tabs = [{ tabId: 't1', tabSessionName: 'bento_0' }];
  const fake = (rows: ReturnType<typeof parseProcessRows>) => {
    const adapter = new ProcTabMemoryAdapter('/nao/existe/tmux.sock', '/nao/existe');
    Object.assign(adapter, { listProcesses: async () => rows, listPanes: async () => new Map([['bento_0', [10]]]) });
    return adapter;
  };

  it('o pid excluído entra como zero e os filhos dele continuam contando', async () => {
    const rows = parseProcessRows(' 10 1 1 fish\n 11 10 2 node\n 12 11 4 node\n');
    const memory = await fake(rows).memoryOfTabs(tabs, { excludedPids: new Set([11]) });
    expect(memory.get('t1')?.terminal).toBe(5 * 1024);
  });

  it('`ps` sem resposta falha no modo estrito em vez de dar zero', async () => {
    await expect(fake([]).memoryOfTabs(tabs, { strict: true })).rejects.toThrow('Não deu para ler os processos');
    expect((await fake([]).memoryOfTabs(tabs)).get('t1')?.total).toBe(0);
  });
});
