import { expect, it } from 'vitest';
import { type OpenConsole } from './ConsoleOpener';
import { ServiceSession, type SessionViewer } from './ServiceSession';
import { type ServiceMessage } from './sessionProtocol';

it('programa que sai justo na mudança de tamanho não trava as seguintes: quem se liga depois vê a tela', async () => {
  let exited = false;
  const console: OpenConsole = {
    pid: 1,
    onData: (listener) => listener('pronto'),
    onExit: () => undefined,
    write: () => undefined,
    resize: () => {
      if (exited) {
        throw new Error('Cannot resize a pty that has already exited');
      }
    },
    pause: () => undefined,
    resume: () => undefined,
    close: () => undefined
  };
  const session = new ServiceSession({ name: 'bento_a', cwd: process.cwd(), env: {}, steps: [{ program: 'x', args: [] }], keepOutputOnExit: false }, { openConsole: () => Promise.resolve(console), windowsBuild: 26100, gone: () => undefined });
  await session.start();
  const received: ServiceMessage[] = [];
  const viewer: SessionViewer = { send: (message) => void received.push(message), backlog: () => 0, isOpen: () => true };

  exited = true;
  await session.attach(viewer, { cols: 100, rows: 30 }).catch(() => undefined);
  exited = false;
  await session.attach(viewer, { cols: 90, rows: 20 });
  await session.text();
  expect(received.at(-1)).toEqual({ result: expect.stringContaining('pronto') });
});
