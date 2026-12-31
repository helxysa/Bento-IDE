import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (...args: unknown[]) => void;

const world = vi.hoisted(() => ({ packaged: true, lock: true, containers: 0, calls: [] as string[], listeners: new Map<string, unknown>() }));

vi.mock('../shared/nodeRuntime', () => ({ isPackagedApp: () => world.packaged }));
vi.mock('./MainContainer', () => ({
  MainContainer: class {
    public readonly logger = { timing: () => undefined, error: () => undefined };
    public readonly tabs = {};
    public readonly registerIpcHandlers = () => undefined;
    public readonly attachWindow = () => undefined;
    public constructor() {
      world.containers += 1;
    }
  }
}));
vi.mock('./buildAppRelease', () => ({ buildAppRelease: () => ({ start: () => undefined }) }));
vi.mock('./buildAppUpdate', () => ({ buildAppUpdate: () => ({ register: () => undefined }) }));
vi.mock('electron', () => ({
  app: {
    setAppUserModelId: () => undefined,
    requestSingleInstanceLock: () => world.lock,
    whenReady: async () => undefined,
    exit: () => void world.calls.push('sair'),
    on: (event: string, listener: unknown) => void world.listeners.set(event, listener)
  },
  BrowserWindow: class {
    public readonly webContents = { once: () => undefined };
    public readonly on = () => undefined;
    public readonly loadFile = async () => undefined;
    public readonly isMinimized = () => true;
    public readonly restore = () => void world.calls.push('restaurar');
    public readonly focus = () => void world.calls.push('focar');
  },
  ipcMain: { handle: () => undefined },
  nativeTheme: {}
}));

async function openBento(state: { packaged: boolean; lock: boolean }) {
  Object.assign(world, state);
  const before = { exception: process.listeners('uncaughtException'), rejection: process.listeners('unhandledRejection') };
  await import('./index');
  // O que o arquivo pendura no processo não pode sobrar para os outros testes.
  process.listeners('uncaughtException').filter((item) => !before.exception.includes(item)).forEach((item) => process.off('uncaughtException', item));
  process.listeners('unhandledRejection').filter((item) => !before.rejection.includes(item)).forEach((item) => process.off('unhandledRejection', item));
}

describe('uma só cópia do Bento aberta', () => {
  beforeEach(() => {
    vi.resetModules();
    Object.assign(world, { containers: 0, calls: [] });
    world.listeners.clear();
  });

  it('a segunda sai sem montar nada: montar já encerra o navegador das abas da primeira', async () => {
    await openBento({ packaged: true, lock: false });
    expect(world.containers).toBe(0);
    expect(world.calls).toEqual(['sair']);
  });

  it('a primeira abre e traz a janela para a frente quando alguém tenta abrir outra', async () => {
    await openBento({ packaged: true, lock: true });
    expect(world.containers).toBe(1);
    (world.listeners.get('second-instance') as Listener)();
    expect(world.calls).toEqual(['restaurar', 'focar']);
  });

  it('em desenvolvimento abre ao lado do instalado', async () => {
    await openBento({ packaged: false, lock: false });
    expect(world.containers).toBe(1);
    expect(world.calls).toEqual([]);
  });
});
