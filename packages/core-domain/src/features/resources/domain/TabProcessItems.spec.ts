import { describe, expect, it } from 'vitest';
import { findTabProcesses, type ProcessSnapshot } from './TabProcessItems';
import { type LiveTmux } from './TabProcessOwnership';

const SOCKET = '/run/bento.sock';
const MB = 1024 * 1024;
const live: LiveTmux = {
  socket: SOCKET,
  serverPid: 100,
  panes: [
    { pane: '%1', session: 'bento_a', pid: 200 },
    { pane: '%2', session: 'bento_a_claude', pid: 300 },
    { pane: '%3', session: 'bento_b', pid: 400 }
  ]
};
const open = new Set(['bento_a', 'bento_b']);

function proc(pid: number, ppid: number, changes: Partial<ProcessSnapshot> = {}): ProcessSnapshot {
  return {
    pid,
    ppid,
    startTime: pid,
    name: 'node',
    tmux: { socket: SOCKET, serverPid: 100, pane: '%1' },
    tabSession: 'bento_a',
    rssBytes: MB,
    cwd: '/proj/app',
    ports: [],
    connectedTo: [],
    bashToolShell: false,
    bentoBrowser: false,
    argv: ['node'],
    executable: '/usr/bin/node',
    envPort: null,
    ...changes
  };
}

const find = (rows: ProcessSnapshot[], selfPid = 999) => findTabProcesses(rows, { live, openTabs: open, selfPid });
const shell = proc(200, 100, { name: 'fish' });

describe('o que cada aba deixou rodando', () => {
  it('servidor no terminal vira um item a partir do primeiro processo abaixo do shell, com a árvore', () => {
    const rows = [shell, proc(201, 200, { name: 'npm' }), proc(202, 201, { ports: [3333], rssBytes: 4 * MB })];
    expect(find(rows).byTab.get('bento_a')).toEqual([
      { pid: 201, startTime: 201, name: 'node', folder: '/proj/app', memoryBytes: 5 * MB, ports: [3333], detached: false, usedBy: [], tree: [{ pid: 201, startTime: 201 }, { pid: 202, startTime: 202 }], launch: { argv: ['node'], executable: '/usr/bin/node', folder: '/proj/app', port: null } }
    ]);
  });

  it('solto: o item é o ancestral solto mais alto com a mesma marca', () => {
    const rows = [proc(500, 1, { name: 'sh' }), proc(501, 500, { ports: [3333] })];
    expect(find(rows).byTab.get('bento_a')).toMatchObject([{ pid: 500, detached: true, ports: [3333] }]);
  });

  it('solto sem porta só entra acima de 100 MB; no terminal, sem porta não entra', () => {
    expect(find([proc(500, 1, { rssBytes: 101 * MB })]).byTab.get('bento_a')).toHaveLength(1);
    expect(find([proc(500, 1, { rssBytes: 99 * MB })]).byTab.size).toBe(0);
    expect(find([shell, proc(201, 200, { rssBytes: 500 * MB })]).byTab.size).toBe(0);
  });

  it('sob o Claude só o que o Bash dele rodou; o wrapper, o claude e os MCPs ficam fora', () => {
    const claudeMark = { tmux: { socket: SOCKET, serverPid: 100, pane: '%2' } };
    const rows = [
      proc(300, 100, { name: 'sh', ...claudeMark }),
      proc(301, 300, { name: 'claude', ports: [9000], ...claudeMark }),
      proc(302, 301, { name: 'node', ports: [9001], ...claudeMark }),
      proc(303, 301, { name: 'bash', bashToolShell: true, ...claudeMark }),
      proc(304, 303, { ports: [5173], ...claudeMark })
    ];
    expect(find(rows).byTab.get('bento_a')).toMatchObject([{ pid: 303, ports: [5173], detached: false }]);
  });

  it('o próprio Bento, o que está acima e abaixo dele, o tmux e o navegador do Bento nunca entram', () => {
    const rows = [
      proc(500, 1, { ports: [1111] }),
      proc(501, 500, { ports: [2222] }),
      proc(502, 501, { ports: [3333] }),
      proc(600, 1, { name: 'tmux: server', ports: [4444] }),
      proc(700, 1, { name: 'chrome', bentoBrowser: true, ports: [5555] }),
      proc(701, 700, { name: 'chrome', ports: [6666] })
    ];
    expect(find(rows, 501).byTab.size).toBe(0);
  });

  it('separa abas fechadas e não identificados; estranho não aparece', () => {
    const rows = [
      proc(500, 1, { tabSession: 'bento_z', ports: [1] }),
      proc(600, 1, { tabSession: null, ports: [2], tmux: { socket: SOCKET, serverPid: 100, pane: '%99' } }),
      proc(700, 1, { tmux: null, tabSession: null, ports: [3] })
    ];
    const found = find(rows);
    expect(found.closed.map((item) => item.pid)).toEqual([500]);
    expect(found.unidentified.map((item) => item.pid)).toEqual([600]);
    expect(found.byTab.size).toBe(0);
  });

  it('filho marcado com outra aba aberta (daemon compartilhado) fica fora da árvore e desmarca o item', () => {
    const rows = [proc(500, 1, { ports: [3333] }), proc(501, 500, { tabSession: 'bento_b', ports: [4444] }), proc(502, 501, { tabSession: 'bento_b' })];
    const [mine] = find(rows).byTab.get('bento_a') ?? [];
    expect(mine).toMatchObject({ pid: 500, ports: [3333], usedBy: ['bento_b'], tree: [{ pid: 500, startTime: 500 }] });
    expect(find(rows).byTab.get('bento_b')).toMatchObject([{ pid: 501, ports: [4444] }]);
  });

  it('o que roda na sessão de um servidor religado é solto da aba dona', () => {
    const relaunched: LiveTmux = { ...live, panes: [...live.panes, { pane: '%7', session: 'bentosrv_ab', pid: 800 }] };
    const rows = [proc(800, 100, { name: 'sh' }), proc(801, 800, { name: 'npm', argv: ['npm run dev'] }), proc(802, 801, { ports: [3333], envPort: 3333 })];
    const [item] = findTabProcesses(rows, { live: relaunched, openTabs: open, selfPid: 999 }).byTab.get('bento_a') ?? [];
    expect(item).toMatchObject({ pid: 801, detached: true, launch: { argv: ['npm run dev'] } });
  });

  it('servidor aberto pelo Bash do Claude: o comando é o do filho, não o do shell dele', () => {
    const rows = [proc(500, 1, { bashToolShell: true, argv: ['bash', '-c', 'source x'] }), proc(501, 500, { argv: ['npm run dev'] }), proc(502, 501, { ports: [5173] })];
    expect(find(rows).byTab.get('bento_a')?.[0]?.launch.argv).toEqual(['npm run dev']);
  });

  it('usado por: outra aba conectada numa porta dele ou trabalhando na mesma pasta', () => {
    const otherMark = { tmux: { socket: SOCKET, serverPid: 100, pane: '%3' }, tabSession: 'bento_b' };
    const server = proc(500, 1, { ports: [3333] });
    const connected = [server, proc(400, 100, { name: 'fish', cwd: '/x', ...otherMark }), proc(401, 400, { cwd: '/x', connectedTo: [3333], ...otherMark })];
    expect(find(connected).byTab.get('bento_a')?.[0]?.usedBy).toEqual(['bento_b']);
    const sameFolder = [server, proc(400, 100, { name: 'fish', ...otherMark })];
    expect(find(sameFolder).byTab.get('bento_a')?.[0]?.usedBy).toEqual(['bento_b']);
    const unknownFolder = [proc(500, 1, { ports: [3333], cwd: '' }), proc(400, 100, { name: 'fish', cwd: '', ...otherMark })];
    expect(find(unknownFolder).byTab.get('bento_a')?.[0]?.usedBy).toEqual([]);
  });
});
