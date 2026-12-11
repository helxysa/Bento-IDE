import { describe, expect, it } from 'vitest';
import { BrowserTabEntries } from './BrowserTabEntries';

function entries(stored: Record<string, number | null>, offsets: Record<string, number> = {}) {
  return new BrowserTabEntries({
    findBinary: async () => '/bin/false',
    profileRoot: '/tmp/bento-entries-spec',
    resolvePortOffset: async (tabId) => offsets[tabId] ?? 40,
    storedPort: async (tabId) => stored[tabId] ?? null
  });
}

describe('BrowserTabEntries', () => {
  it('volta na porta que o Claude da aba já conhece, mesmo que outra aba peça a mesma base', async () => {
    const list = entries({ a: 39341 });
    expect((await list.getOrCreate('a')).port).toBe(39341);
    expect((await list.getOrCreate('b')).port).toBe(39340);
  });

  it('sem porta gravada usa 39300 + portOffset e pula as portas já usadas', async () => {
    const list = entries({});
    expect((await list.getOrCreate('a')).port).toBe(39340);
    expect((await list.getOrCreate('b')).port).toBe(39341);
  });

  it('chamadas simultâneas da mesma aba criam uma entrada só', async () => {
    const list = entries({});
    const [first, second] = await Promise.all([list.getOrCreate('a'), list.getOrCreate('a')]);
    expect(first).toBe(second);
    expect(list.size).toBe(1);
  });

  it('falha ao ler a porta gravada cai na porta calculada', async () => {
    const list = new BrowserTabEntries({
      findBinary: async () => '/bin/false',
      profileRoot: '/tmp/bento-entries-spec',
      resolvePortOffset: async () => 7,
      storedPort: async () => Promise.reject(new Error('sem arquivo'))
    });
    expect((await list.getOrCreate('a')).port).toBe(39307);
  });
});
