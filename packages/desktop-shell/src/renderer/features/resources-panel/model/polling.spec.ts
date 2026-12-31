import { afterEach, describe, expect, it, vi } from 'vitest';
import { startPolling } from './polling';

afterEach(() => vi.useRealTimers());

describe('leitura do consumo', () => {
  it('fechado ou com a janela escondida não lê', async () => {
    vi.useFakeTimers();
    const read = vi.fn(async () => undefined);
    startPolling(false, read, 10, () => true);
    const stop = startPolling(true, read, 10, () => false);
    await vi.advanceTimersByTimeAsync(50);
    stop();
    expect(read).not.toHaveBeenCalled();
  });

  it('lê já, não atropela uma leitura lenta e para quando mandam', async () => {
    vi.useFakeTimers();
    let finish = () => undefined as void;
    const read = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const stop = startPolling(true, read, 10, () => true);
    await vi.advanceTimersByTimeAsync(35);
    expect(read).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(10);
    expect(read).toHaveBeenCalledTimes(2);
    stop();
    finish();
    await vi.advanceTimersByTimeAsync(30);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
