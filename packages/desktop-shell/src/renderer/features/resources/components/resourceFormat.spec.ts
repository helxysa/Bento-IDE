import { describe, expect, it } from 'vitest';
import { formatBytes, formatUptime, memoryPartsTitle } from './resourceFormat';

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

  it('dica da RAM por parte, com quantos terminais de comando', () => {
    const mb = 1024 ** 2;
    expect(memoryPartsTitle({ claude: 800 * mb, browser: 0, commandTerminals: 12 * mb, commandTerminalCount: 7, terminal: 3 * mb, detached: 0 }).split('\n')).toEqual([
      'Claude e MCPs: 800 MB',
      'Navegador: 0 B',
      '7 terminais de comando: 12 MB',
      'Terminal: 3,0 MB'
    ]);
    expect(memoryPartsTitle({ claude: 0, browser: 0, commandTerminals: 0, commandTerminalCount: 0, terminal: 0, detached: 5 * mb })).toContain('Soltos: 5,0 MB');
    expect(memoryPartsTitle(undefined)).toContain('RAM dos processos');
  });
});
