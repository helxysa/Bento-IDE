import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { linuxOnly, openTestSessions, testProcessMemory, type TestSessions } from '@bento/test-support';
import { type ProcessMemory, type ProcessRow } from '../../../shared/processMemory';
import { ProcEnviron, resolveSocketPath } from './procReader';
import { looseProcesses, sumTreeRss, TabMemoryAdapter, tabMemoryOf } from './TabMemoryAdapter';
import { parsePanePids } from './tmuxPanePids';

const MB = 1024 * 1024;
const row = (pid: number, ppid: number, megabytes: number, comm = 'x'): ProcessRow => ({ pid, ppid, rssBytes: megabytes * MB, comm });

describe('soma da RAM', () => {
  it('conta cada árvore uma vez só', () => {
    const rows = [row(10, 1, 10), row(11, 10, 5), row(12, 11, 2), row(20, 1, 9)];
    expect(sumTreeRss(rows, [11])).toBe(7 * MB);
    expect(sumTreeRss(rows, [11, 12, 404])).toBe(7 * MB);
    const seen = new Set<number>();
    expect(sumTreeRss(rows, [12], seen)).toBe(2 * MB);
    expect(sumTreeRss(rows, [11], seen)).toBe(5 * MB);
  });

  it('lê os panes por sessão', () => {
    expect([...parsePanePids('a\t10\na\t11\nb_claude\t12\n\nruim\n')]).toEqual([
      ['a', [10, 11]],
      ['b_claude', [12]]
    ]);
  });

  it('acha o navegador da aba pelo perfil, em qualquer navegador; o da pessoa não entra', async () => {
    const profiles = path.resolve('perfis');
    const args: Record<number, string[]> = {
      30: ['msedge', `--user-data-dir=${path.join(profiles, 't1')}`],
      31: ['msedge', '--type=gpu-process', `--user-data-dir=${path.join(profiles, 't1')}`],
      40: ['chrome', `--user-data-dir=${path.resolve('outro', 't1')}`]
    };
    const processes: ProcessMemory = {
      list: async () => [row(30, 1, 100, 'msedge.exe'), row(31, 30, 50, 'msedge.exe'), row(40, 1, 700, 'chrome.exe')],
      argsOf: async (pid) => args[pid] ?? []
    };
    const adapter = new TabMemoryAdapter({ processes, sessionPids: async () => new Map(), tabMarks: async () => new Map(), browserProfileRoot: profiles });
    expect((await adapter.memoryOfTabs([{ tabId: 't1', tabSessionName: 'bento_t_1' }])).get('t1')).toMatchObject({ browser: 150 * MB, total: 150 * MB });
  });
});

describe('memória dos processos soltos da aba', () => {
  const one = (pid: number, ppid: number): ProcessRow => ({ pid, ppid, rssBytes: 1, comm: 'node' });
  const tab = (index: number) => ({ tabId: `t${index}`, tabSessionName: `bento_${index}` });

  it('solto marcado entra uma vez só, com os filhos; filho de pane não repete', () => {
    const rows = [one(10, 1), one(11, 10), one(20, 1), one(21, 20)];
    const panes = new Map([['bento_0', [10]]]);
    expect(looseProcesses(rows, panes, new Map()).map((item) => item.pid)).toEqual([20, 21]);
    const marks = new Map([[20, 'bento_0'], [21, 'bento_0']]);
    expect(tabMemoryOf(tab(0), rows, { panes, browsers: [], marks })).toMatchObject({ terminal: 2, detached: 2, total: 4 });
  });

  it('um Bento aberto pelo terminal da aba não conta como solto', () => {
    const rows = [one(20, 1), one(30, 1), one(31, 30), one(32, 31)];
    expect(looseProcesses(rows, new Map(), new Map(), 31).map((item) => item.pid)).toEqual([20, 30]);
  });

  it('servidor religado (bentosrv_) conta como solto da aba dona', () => {
    expect(looseProcesses([one(40, 1), one(41, 40)], new Map([['bentosrv_ab', [40]]]), new Map(), 999).map((item) => item.pid)).toEqual([40, 41]);
  });

  it('20 abas e 600 processos em menos de 50 ms (R70)', () => {
    const rows = Array.from({ length: 600 }, (_, index) => one(index + 2, index < 40 ? 1 : (index % 40) + 2));
    const panes = new Map<string, number[]>(Array.from({ length: 20 }, (_, index) => [`bento_${index}`, [index + 2]]));
    const started = performance.now();
    const marks = new Map(looseProcesses(rows, panes, new Map()).map((item) => [item.pid, `bento_${item.pid % 20}`]));
    for (let index = 0; index < 20; index += 1) {
      tabMemoryOf(tab(index), rows, { panes, browsers: [], marks });
    }
    expect(performance.now() - started).toBeLessThan(50);
  });
});

// Fluxo real, sem janela: sessões de verdade desta máquina, cada uma com um programa parado.
describe('TabMemoryAdapter com sessões reais', () => {
  let sessions: TestSessions;
  beforeAll(async () => {
    sessions = await openTestSessions();
  });
  afterAll(() => sessions.stop());

  it('soma a RAM por parte (terminal, Claude, terminais de comando) e dá zero para aba sem sessão', async () => {
    const run = { program: process.execPath, args: ['-e', 'setInterval(() => {}, 1000)'] };
    for (const name of ['bento_t_1', 'bento_t_1_claude', 'bento_t_1_cmd1', 'bento_t_1_cmd2']) {
      await sessions.terminals.ensureSession({ sessionName: name, workingDirectory: sessions.dir, tabIndex: 1, portOffset: 0, command: { kind: 'program', run } });
    }
    const adapter = new TabMemoryAdapter({ processes: testProcessMemory, sessionPids: sessions.processIds, tabMarks: sessions.tabMarks, browserProfileRoot: path.join(sessions.dir, 'browser') });
    const memory = await adapter.memoryOfTabs([
      { tabId: 't1', tabSessionName: 'bento_t_1' },
      { tabId: 't2', tabSessionName: 'bento_t_2' }
    ]);
    const t1 = memory.get('t1') ?? { terminal: 0, claude: 0, commandTerminals: 0, commandTerminalCount: 0, browser: 0, detached: 0, total: -1 };
    // Um Node parado passa de 10 MB: menos que isso seria só a casca da sessão.
    expect([t1.terminal, t1.claude, t1.commandTerminals].every((bytes) => bytes > 1 * MB)).toBe(true);
    expect(t1.commandTerminalCount).toBe(2);
    expect(t1.total).toBe(t1.terminal + t1.claude + t1.commandTerminals + t1.browser);
    expect(memory.get('t2')?.total).toBe(0);
  });

  linuxOnly('a marca da aba lida do ambiente do processo, em /proc').it('programa que se soltou do terminal conta na aba dele, mesmo com o endereço por um link simbólico', async () => {
    const run = { program: '/bin/sh', args: ['-c', 'setsid -f sleep 20; sleep 30'] };
    await sessions.terminals.ensureSession({ sessionName: 'bento_t_3', workingDirectory: sessions.dir, tabIndex: 3, portOffset: 0, command: { kind: 'program', run } });
    const linked = path.join(sessions.dir, 'link');
    fs.symlinkSync(path.dirname(sessions.socketPath), linked);
    const environ = new ProcEnviron();
    const adapter = new TabMemoryAdapter({
      processes: testProcessMemory,
      sessionPids: sessions.processIds,
      tabMarks: async (pids) => environ.tabSessionsOf(pids, await resolveSocketPath(path.join(linked, 'bento.sock'))),
      browserProfileRoot: path.join(sessions.dir, 'browser')
    });
    const detached = async () => (await adapter.memoryOfTabs([{ tabId: 't3', tabSessionName: 'bento_t_3' }])).get('t3')?.detached ?? 0;
    await expect.poll(detached, { timeout: 10_000, interval: 200 }).toBeGreaterThan(0);
  });
});
