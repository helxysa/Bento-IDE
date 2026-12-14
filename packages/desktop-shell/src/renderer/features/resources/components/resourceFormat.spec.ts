import { describe, expect, it } from 'vitest';
import { formatBytes, formatUptime } from './resourceFormat';

describe('resourceFormat', () => {
  it('bytes em português, com "calculando…" para null', () => {
    expect(formatBytes(null)).toBe('calculando…');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2.3 * 1024 ** 3)).toBe('2,3 GB');
    expect(formatBytes(150 * 1024 ** 2)).toBe('150 MB');
  });

  it('tempo no ar em min, h e d', () => {
    const now = Date.parse('2026-12-14T12:00:00Z');
    expect(formatUptime(null, now)).toBe('');
    expect(formatUptime('2026-12-14T11:48:00Z', now)).toBe('12 min');
    expect(formatUptime('2026-12-14T09:00:00Z', now)).toBe('3 h');
    expect(formatUptime('2026-12-12T12:00:00Z', now)).toBe('2 d');
  });
});
