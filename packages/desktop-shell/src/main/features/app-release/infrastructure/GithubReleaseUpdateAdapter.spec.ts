import { describe, expect, it, vi } from 'vitest';
import { GithubReleaseUpdateAdapter, type ReleaseUpdater } from './GithubReleaseUpdateAdapter';

function setup(active: boolean, check: () => Promise<unknown> = async () => null) {
  const updater: ReleaseUpdater = {
    isUpdaterActive: () => active,
    checkForUpdates: vi.fn(check),
    quitAndInstall: vi.fn(),
    install: vi.fn(() => true)
  };
  let downloaded: ((version: string) => void) | null = null;
  const notify = vi.fn();
  const logError = vi.fn();
  const adapter = new GithubReleaseUpdateAdapter({
    updater,
    onDownloaded: (listener) => {
      downloaded = listener;
    },
    notify,
    logError
  });
  return { adapter, updater, notify, logError, emitDownloaded: (version: string) => downloaded?.(version) };
}

describe('GithubReleaseUpdateAdapter', () => {
  it('fora do AppImage não procura nem instala nada', () => {
    const { adapter, updater } = setup(false);
    adapter.start();
    adapter.installPending();
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
    expect(updater.install).not.toHaveBeenCalled();
  });

  it('sem versão baixada, fechar não instala', () => {
    const { adapter, updater } = setup(true);
    adapter.start();
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
    adapter.installPending();
    expect(updater.install).not.toHaveBeenCalled();
  });

  it('versão baixada: avisa, e fechar instala uma vez só', () => {
    const { adapter, updater, notify, emitDownloaded } = setup(true);
    adapter.start();
    emitDownloaded('0.2.0');
    expect(notify).toHaveBeenCalledWith('Versão 0.2.0 baixada. Clique para reiniciar e atualizar.', expect.any(Function));
    adapter.installPending();
    adapter.installPending();
    expect(updater.install).toHaveBeenCalledTimes(1);
    expect(updater.install).toHaveBeenCalledWith(true, false);
  });

  it('clicar no aviso reinicia já na versão nova', () => {
    const { adapter, updater, notify, emitDownloaded } = setup(true);
    adapter.start();
    emitDownloaded('0.2.0');
    (notify.mock.calls[0]?.[1] as () => void)();
    expect(updater.quitAndInstall).toHaveBeenCalledWith(true, true);
    adapter.installPending();
  });

  it('falha de rede vai para o log, sem derrubar o app', async () => {
    const { adapter, logError } = setup(true, async () => {
      throw new Error('sem rede');
    });
    adapter.start();
    await vi.waitFor(() => expect(logError).toHaveBeenCalledWith('sem rede'));
    adapter.installPending();
  });

  it('release rápida procura a cada volta; desligada, só depois de 6 h', async () => {
    vi.useFakeTimers();
    try {
      let hot = true;
      let clock = 0;
      const updater: ReleaseUpdater = { isUpdaterActive: () => true, checkForUpdates: vi.fn(async () => null), quitAndInstall: vi.fn(), install: vi.fn(() => true) };
      const adapter = new GithubReleaseUpdateAdapter({ updater, onDownloaded: () => undefined, notify: vi.fn(), logError: vi.fn(), hotRelease: async () => hot, now: () => clock, intervalMs: 1000 });
      adapter.start();
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1000);
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(2);
      hot = false;
      clock = 60_000;
      await vi.advanceTimersByTimeAsync(1000);
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(2);
      clock = 7 * 60 * 60 * 1000;
      await vi.advanceTimersByTimeAsync(1000);
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(3);
      adapter.installPending();
    } finally {
      vi.useRealTimers();
    }
  });
});
