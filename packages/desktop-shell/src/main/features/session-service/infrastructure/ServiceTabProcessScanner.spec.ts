import { describe, expect, it } from 'vitest';
import { type OpenProgram } from '../../../shared/openPrograms';
import { type SessionInfo } from './sessionProtocol';
import { ServiceTabProcessScanner } from './ServiceTabProcessScanner';

const session = (name: string, pid: number, alive = true): SessionInfo => ({ name, alive, pid, atShell: true, title: '', lastActivityEpochSec: 0 });
const program = (pid: number, ppid: number, executable: string, extra: Partial<OpenProgram> = {}): OpenProgram => ({ pid, ppid, startTime: pid, rssBytes: 5, executable, args: [executable], ports: [], connectedTo: [], ...extra });

const NODE = 'C:\\Program Files\\nodejs\\node.exe';
const PWSH = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe';
const CLAUDE = 'C:\\Users\\u\\.local\\bin\\claude.exe';
const BENTO = 900;

function scannerOf(sessions: ReadonlyArray<SessionInfo>, programs: ReadonlyArray<OpenProgram>): ServiceTabProcessScanner {
  return new ServiceTabProcessScanner({ list: async () => sessions }, { list: async () => programs }, BENTO);
}

describe('o que cada aba deixou rodando, pelo serviço de sessões', () => {
  it('servidor aberto no terminal da aba: a árvore dele, o programa que escuta e sem pasta', async () => {
    // O serviço é filho do Bento que o abriu: nem por isso as sessões são do próprio Bento.
    const programs = [program(BENTO, 1, 'C:\\Bento.exe'), program(50, BENTO, 'C:\\Bento.exe'), program(100, 50, PWSH), program(101, 100, NODE), program(102, 101, NODE, { ports: [5173, 5173] }), program(300, 1, NODE, { ports: [80] })];
    const found = await scannerOf([session('bento_a', 100)], programs).scan(['bento_a']);
    expect(found).toMatchObject({ ok: true, closed: [], unidentified: [] });
    expect(found.byTab.get('bento_a')).toMatchObject([{ pid: 101, startTime: 101, name: 'node', folder: '', memoryBytes: 10, ports: [5173], detached: false, usedBy: [], tree: [{ pid: 101 }, { pid: 102 }] }]);
  });

  it('do Claude só entra o que um comando dele abriu: nem ele, nem os MCPs', async () => {
    const programs = [
      program(200, 50, CLAUDE, { ports: [4000] }),
      program(201, 200, NODE, { args: [NODE, 'mcp.js'], ports: [4001] }),
      program(202, 200, 'C:\\Git\\bin\\bash.exe', { args: ['C:\\Git\\bin\\bash.exe', '-c', 'npm run dev'] }),
      program(203, 202, NODE, { ports: [4002] }),
      program(100, 50, PWSH),
      program(110, 100, CLAUDE, { ports: [4003] })
    ];
    const found = await scannerOf([session('bento_a_claude', 200), session('bento_a', 100)], programs).scan(['bento_a']);
    expect(found.byTab.get('bento_a')?.map((item) => [item.pid, item.ports])).toEqual([[202, [4002]]]);
  });

  it('outra aba ligada na porta aparece como quem usa; sessão sem aba é de aba fechada; a que já saiu não conta', async () => {
    const programs = [program(100, 50, PWSH), program(101, 100, NODE, { ports: [3000] }), program(400, 50, PWSH), program(401, 400, NODE, { connectedTo: [3000] }), program(500, 50, PWSH), program(501, 500, NODE, { ports: [3001] }), program(600, 50, PWSH), program(601, 600, NODE, { ports: [3002] })];
    const found = await scannerOf([session('bento_a', 100), session('bento_b', 400), session('bento_z', 500), session('bento_a_cmd1', 600, false)], programs).scan(['bento_a', 'bento_b']);
    expect(found.byTab.get('bento_a')).toMatchObject([{ pid: 101, usedBy: ['bento_b'] }]);
    expect(found.closed.map((item) => item.pid)).toEqual([501]);
  });

  it('serviço ou Windows que não respondem: não deu para conferir, nunca "nada rodando"', async () => {
    const broken = async (): Promise<never> => Promise.reject(new Error('ocupado'));
    expect((await new ServiceTabProcessScanner({ list: broken }, { list: async () => [] }).scan([])).ok).toBe(false);
    expect((await new ServiceTabProcessScanner({ list: async () => [] }, { list: broken }).scan([])).ok).toBe(false);
  });
});
