import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeNoticeLater, NOTICE_MS } from './closeNoticeLater';

describe('closeNoticeLater (aviso da barra que fecha sozinho)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('fica à vista até o tempo acabar e então fecha', () => {
    const close = vi.fn();
    closeNoticeLater('O terminal não abriu.', close);
    vi.advanceTimersByTime(NOTICE_MS - 1);
    expect(close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledOnce();
  });

  it('fechado antes ou trocado por outro aviso: a contagem antiga não vale mais', () => {
    const close = vi.fn();
    closeNoticeLater('O terminal não abriu.', close)?.();
    vi.runAllTimers();
    expect(close).not.toHaveBeenCalled();
  });

  it('sem aviso não conta nada', () => {
    closeNoticeLater(null, vi.fn());
    expect(vi.getTimerCount()).toBe(0);
  });
});
