import { describe, expect, it, vi } from 'vitest';
import { ChangedFilesFeed } from './ChangedFilesFeed';

const FILE = { path: '/p/a.ts', label: 'a.ts', group: '', status: 'modified' as const };

describe('ChangedFilesFeed', () => {
  it('manda a lista da aba ativa para a view dela', async () => {
    const publish = vi.fn();
    const scan = vi.fn().mockResolvedValue([FILE]);
    const feed = new ChangedFilesFeed({
      activeTarget: async () => ({ tabId: 't1', workspaceDirectory: '/p', projectDirectory: '/p', claimed: new Map() }),
      scan,
      publish
    });

    await feed.tick();

    expect(scan).toHaveBeenCalledWith({ tabId: 't1', workspaceDirectory: '/p', projectDirectory: '/p', claimed: new Map() });
    expect(publish).toHaveBeenCalledWith('t1', [FILE]);
    expect(feed.sentFile('t1', '/p/a.ts')).toEqual(FILE);
    expect(feed.sentFile('t1', '/etc/passwd')).toBeNull();
    expect(feed.sentFile('t2', '/p/a.ts')).toBeNull();
  });

  it('sem aba ativa ou com falha de leitura, não manda nada', async () => {
    const publish = vi.fn();
    await new ChangedFilesFeed({ activeTarget: async () => null, scan: vi.fn(), publish }).tick();
    await new ChangedFilesFeed({
      activeTarget: async () => ({ tabId: 't1', workspaceDirectory: '/p', projectDirectory: '/p', claimed: new Map() }),
      scan: () => Promise.reject(new Error('git')),
      publish
    }).tick();

    expect(publish).not.toHaveBeenCalled();
  });

  it('um ciclo não começa antes do anterior terminar', async () => {
    let release: (files: never[]) => void = () => undefined;
    const scan = vi.fn(() => new Promise<never[]>((resolve) => (release = resolve)));
    const feed = new ChangedFilesFeed({
      activeTarget: async () => ({ tabId: 't1', workspaceDirectory: '/p', projectDirectory: '/p', claimed: new Map() }),
      scan,
      publish: vi.fn()
    });

    const first = feed.tick();
    await feed.tick();
    await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(1));
    release([]);
    await first;
    expect(scan).toHaveBeenCalledTimes(1);
  });
});
