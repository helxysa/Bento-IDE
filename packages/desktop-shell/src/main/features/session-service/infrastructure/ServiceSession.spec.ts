import { expect, it } from 'vitest';
import { type OpenConsole } from './ConsoleOpener';
import { ServiceSession, type SessionViewer } from './ServiceSession';
import { type ServiceMessage } from './sessionProtocol';

const nothing = (): void => undefined;

/** Sessão de um programa só, num console de mentira, e o que recebe quem a vê. */
async function openSession(overrides: Partial<OpenConsole>) {
  const console: OpenConsole = { pid: 1, onData: nothing, onExit: nothing, write: nothing, resize: nothing, pause: nothing, resume: nothing, close: nothing, ...overrides };
  const session = new ServiceSession({ name: 'bento_a', cwd: process.cwd(), env: {}, steps: [{ program: 'x', args: [] }], keepOutputOnExit: false }, { openConsole: () => Promise.resolve(console), windowsBuild: 26100, gone: nothing });
  await session.start();
  const received: ServiceMessage[] = [];
  const viewer: SessionViewer = { send: (message) => void received.push(message), backlog: () => 0, isOpen: () => true };
  return { session, viewer, received };
}

it('programa que sai justo na mudança de tamanho não trava as seguintes: quem se liga depois vê a tela', async () => {
  let exited = false;
  const { session, viewer, received } = await openSession({
    onData: (listener) => listener('pronto'),
    resize: () => {
      if (exited) {
        throw new Error('Cannot resize a pty that has already exited');
      }
    }
  });
  exited = true;
  await session.attach(viewer, { cols: 100, rows: 30 }).catch(() => undefined);
  exited = false;
  await session.attach(viewer, { cols: 90, rows: 20 });
  await session.text();
  expect(received.at(-1)).toEqual({ result: expect.stringContaining('pronto') });
});

it('programa que sai enquanto alguém se liga: quem chega recebe o fim, e não uma tela parada', async () => {
  let exit: (code: number) => void = nothing;
  const { session, viewer, received } = await openSession({
    onExit: (listener) => {
      exit = listener;
    }
  });
  const attaching = session.attach(viewer);
  exit(0);
  await attaching;
  await session.text();
  expect(received).toEqual([{ exit: 0 }]);
});
