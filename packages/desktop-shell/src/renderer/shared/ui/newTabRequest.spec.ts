import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasNewTabRequest, requestNewTab, takeNewTabRequest } from './newTabRequest';

afterEach(() => vi.useRealTimers());

describe('pedido de aba nova vindo da lateral', () => {
  it('vale uma vez, só para o projeto pedido, e o último vence', () => {
    requestNewTab({ projectId: 'p1', title: 'a' });
    requestNewTab({ projectId: 'p2', title: 'b', tag: 'feat' });
    expect(hasNewTabRequest('p1')).toBe(false);
    expect(takeNewTabRequest('p1')).toBeNull();
    expect(takeNewTabRequest('p2')).toEqual({ title: 'b', tag: 'feat' });
    expect(takeNewTabRequest('p2')).toBeNull();
  });

  it('pedido velho não vira aba depois', () => {
    vi.useFakeTimers();
    requestNewTab({ projectId: 'p1' });
    vi.advanceTimersByTime(60_001);
    expect(takeNewTabRequest('p1')).toBeNull();
  });
});
