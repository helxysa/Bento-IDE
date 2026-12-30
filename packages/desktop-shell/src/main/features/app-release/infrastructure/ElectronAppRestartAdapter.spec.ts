import { describe, expect, it, vi } from 'vitest';
import { ElectronAppRestartAdapter } from './ElectronAppRestartAdapter';

function setup(env: NodeJS.ProcessEnv, installedPath: string | null = null, options: { readonly installerReopens?: boolean; readonly byHand?: boolean } = {}) {
  const calls: string[] = [];
  const relaunch = vi.fn(() => calls.push('relaunch'));
  const reopen = vi.fn((execPath: string, args: ReadonlyArray<string>) => calls.push(`reopen ${execPath} ${args.join(' ')}`));
  const adapter = new ElectronAppRestartAdapter({
    runningVersion: () => '0.1.44',
    pendingVersion: () => '0.1.45',
    ensureInstallable: async () => undefined,
    installPending: () => {
      calls.push('install');
      return options.installerReopens === true;
    },
    shutdown: () => calls.push('shutdown'),
    relaunch,
    reopen,
    exit: (code) => calls.push(`exit ${code}`),
    env,
    argv: ['/tmp/.mount_bento/bento', '--no-sandbox'],
    installedPath: () => installedPath,
    updatesByHand: () => options.byHand === true,
    openDownloadPage: () => void calls.push('página')
  });
  return { adapter, calls, relaunch, reopen };
}

describe('Reiniciar agora (sem abrir janela nem reiniciar de verdade)', () => {
  it('encerra sem matar o tmux, instala, reabre e sai, nessa ordem', () => {
    const { adapter, calls } = setup({ APPIMAGE: '/home/h/Apps/Bento.AppImage' });
    expect(adapter.runningVersion()).toBe('0.1.44');
    expect(adapter.pendingVersion()).toBe('0.1.45');
    adapter.restart();
    expect(calls).toEqual(['shutdown', 'install', 'reopen /home/h/Apps/Bento.AppImage --no-sandbox', 'exit 0']);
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

  it('quando o instalador reabre o app (Windows), ele só sai: reabrir por aqui abriria a versão velha no meio da troca', () => {
    const { adapter, calls } = setup({}, null, { installerReopens: true });
    adapter.restart();
    expect(calls).toEqual(['shutdown', 'install', 'exit 0']);
  });

  it('no Portable, ou com o instalador barrado, a troca é da pessoa: abre a página de download', () => {
    expect(setup({}).adapter.updatesByHand()).toBe(false);
    const { adapter, calls } = setup({}, null, { byHand: true });
    expect(adapter.updatesByHand()).toBe(true);
    adapter.openDownloadPage();
    expect(calls).toEqual(['página']);
  });

  it('fora do AppImage usa o padrão do Electron', () => {
    const { adapter, calls } = setup({});
    adapter.restart();
    expect(calls).toEqual(['shutdown', 'install', 'relaunch', 'exit 0']);
  });
});
