import { describe, expect, it, vi } from 'vitest';
import { ClaudeToolsSweeper } from './ClaudeToolsSweeper';

describe('passada do reabrir', () => {
  it('uma de cada vez e falha não derruba a próxima', async () => {
    let finish: () => void = () => undefined;
    const once = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const sweeper = new ClaudeToolsSweeper(once);
    const first = sweeper.run();
    await sweeper.run();
    expect(once).toHaveBeenCalledTimes(1);
    finish();
    await first;
    once.mockImplementationOnce(() => Promise.reject(new Error('x')));
    await sweeper.run();
    expect(once).toHaveBeenCalledTimes(2);
  });
});
