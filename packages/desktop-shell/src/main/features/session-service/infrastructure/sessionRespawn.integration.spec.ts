import { Terminal } from '@xterm/headless';
import { afterEach, expect, vi } from 'vitest';
import { type EnsureTerminalSessionRequest, type ProgramCall } from '@bento/core-domain';
import { connectToService, openTestSessions, type TestSessions, windowsOnly } from '@bento/test-support';
import { sessionAddressOf } from './sessionAddress';
import { SessionServiceClient } from './SessionServiceClient';

const { describe, it } = windowsOnly('o serviço de sessões do Windows; no Linux quem troca o programa é o tmux');
const WAIT = { timeout: 20_000, interval: 50 };
const FOREVER = 'setInterval(() => {}, 1000);';
const SIZE = { cols: 100, rows: 30 };

const open: TestSessions[] = [];

afterEach(async () => {
  await Promise.all(open.splice(0).map((sessions) => sessions.stop()));
});

describe('trocar o programa de uma sessão aberta', { timeout: 60_000 }, () => {
  it('programa trocado: quem olha continua ligado, a tela cheia do antigo some e o que se digita vai para o novo', async () => {
    const sessions = await openTestSessions();
    open.push(sessions);
    const address = sessionAddressOf(sessions.socketPath);
    const client = new SessionServiceClient({ address, startService: () => undefined });
    const run = (script: string): ProgramCall => ({ program: process.execPath, args: ['-e', script] });
    const request = (script: string): EnsureTerminalSessionRequest => ({ sessionName: 'bento_a', workingDirectory: sessions.dir, tabIndex: 1, portOffset: 0, command: { kind: 'program', run: run(script) } });
    await sessions.terminals.ensureSession(request(`process.stdout.write('\\x1b[?1049h\\x1b[?25l\\x1b[HTELA CHEIA');${FOREVER}`));
    const viewer = await connectToService(address);
    viewer.send({ op: 'attach', name: 'bento_a', ...SIZE });
    await vi.waitFor(async () => expect((await client.view('bento_a'))?.screen.trimEnd()).toBe('TELA CHEIA'), WAIT);
    await sessions.terminals.respawn(request(`process.stdin.on('data',(d)=>console.log('NOVO['+d.toString().trim()+']'));console.log('pronto');`));
    await vi.waitFor(() => expect(viewer.shown()).toContain('pronto'), WAIT);
    viewer.send({ op: 'write', data: 'oi\r' });
    await vi.waitFor(() => expect(viewer.shown()).toContain('NOVO[oi]'), WAIT);
    const terminal = new Terminal({ ...SIZE, allowProposedApi: true });
    await new Promise<void>((done) => terminal.write(viewer.shown(), done));
    expect(terminal.buffer.active.type).toBe('normal');
    expect(terminal.buffer.active.getLine(0)?.translateToString(true)).toBe('pronto');
    expect((await client.list()).find((session) => session.name === 'bento_a')).toMatchObject({ alive: true, atShell: false });
    viewer.socket.destroy();
    await expect(client.respawn('bento_x', [])).rejects.toThrow('não existe mais');
  });
});
