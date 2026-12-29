import { describe, expect, it, vi } from 'vitest';
import { ElectronAppRestartAdapter } from './ElectronAppRestartAdapter';

function setup(env: NodeJS.ProcessEnv, installedPath: string | null = null) {
  const calls: string[] = [];
  const relaunch = vi.fn(() => calls.push('relaunch'));
  const reopen = vi.fn((execPath: string, args: ReadonlyArray<string>) => calls.push(`reopen ${execPath} ${args.join(' ')}`));
  const adapter = new ElectronAppRestartAdapter({
    runningVersion: () => '0.1.44',
    pendingVersion: () => '0.1.45',
    installPending: () => calls.push('install'),
    shutdown: () => calls.push('shutdown'),
    relaunch,
    reopen,
    exit: (code) => calls.push(`exit ${code}`),
    env,
    argv: ['/tmp/.mount_bento/bento', '--no-sandbox'],
    installedPath: () => installedPath
  });
  return { adapter, calls, relaunch, reopen };
}

describe('Reiniciar agora (sem abrir janela nem reiniciar de verdade)', () => {
  it('instala, encerra sem matar o tmux, reabre e sai, nessa ordem', () => {
    const { adapter, calls } = setup({ APPIMAGE: '/home/h/Apps/Bento.AppImage' });
    expect(adapter.runningVersion()).toBe('0.1.44');
    expect(adapter.pendingVersion()).toBe('0.1.45');
    adapter.restart();
    expect(calls).toEqual(['install', 'shutdown', 'reopen /home/h/Apps/Bento.AppImage --no-sandbox', 'exit 0']);
  });

  it('no AppImage nunca usa app.relaunch (o filho dele não consegue montar o AppImage)', () => {
    const { adapter, relaunch } = setup({ APPIMAGE: '/home/h/Apps/Bento.AppImage' });
    adapter.restart();
    expect(relaunch).not.toHaveBeenCalled();
  });

  it('reabre pelo arquivo novo quando o nome mudou, nunca pela montagem em /tmp', () => {
    const { adapter, reopen } = setup({ APPIMAGE: '/home/h/Apps/Bento-0.1.44.AppImage' }, '/home/h/Apps/Bento-0.1.45.AppImage');
    adapter.restart();
    expect(reopen).toHaveBeenCalledWith('/home/h/Apps/Bento-0.1.45.AppImage', ['--no-sandbox']);
  });

  it('fora do AppImage usa o padrão do Electron', () => {
    const { adapter, calls } = setup({});
    adapter.restart();
    expect(calls).toEqual(['install', 'shutdown', 'relaunch', 'exit 0']);
  });
});
