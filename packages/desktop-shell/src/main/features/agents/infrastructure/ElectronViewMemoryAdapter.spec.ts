import { describe, expect, it } from 'vitest';
import { ElectronViewMemoryAdapter } from './ElectronViewMemoryAdapter';

describe('ElectronViewMemoryAdapter', () => {
  it('junta o pid de cada view com a métrica do Electron; aba sem métrica fica de fora', async () => {
    const adapter = new ElectronViewMemoryAdapter({
      views: () => [{ tabId: 'a', pid: 10 }, { tabId: 'b', pid: 11 }],
      metrics: () => [{ pid: 10, workingSetKb: 300_000 }, { pid: 99, workingSetKb: 1 }]
    });
    expect(await adapter.memoryOfViews()).toEqual(new Map([['a', 300_000 * 1024]]));
  });
});
