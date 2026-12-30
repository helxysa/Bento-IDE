import { describe, expect, it } from 'vitest';
import { type DiagnosticLogEntry } from '../../../../shared/contracts/diagnostics-ipc';
import { summarizeFluency } from './fluencySummary';

function entry(details: Record<string, unknown>): DiagnosticLogEntry {
  const base = { paintN: 0, echoN: 0, longTaskN: 0, viewWidth: 2544, hz: 100, backend: 'xwayland' };
  return { id: '1', timestamp: '', level: 'info', scope: 'fluency', event: 'ide.fluency', message: '', details: { ...base, ...details } } as DiagnosticLogEntry;
}

describe('summarizeFluency', () => {
  it('junta por backend, largura e Hz, com a mediana dos p95 e a soma das contagens', () => {
    const groups = summarizeFluency([
      entry({ paintN: 30, paintP95Ms: 20 }),
      entry({ paintN: 40, paintP95Ms: 40, longTaskN: 2, longTaskMaxMs: 90 }),
      entry({ paintN: 25, paintP95Ms: 30, longTaskN: 1, longTaskMaxMs: 60 }),
      entry({ backend: 'wayland', echoN: 50, echoP95Ms: 12 })
    ]);
    expect(groups).toEqual([
      { key: 'xwayland|2544|100', label: 'XWayland, 2544 px, 100 Hz', paint: { p95Ms: 30, count: 95 }, echo: { p95Ms: null, count: 0 }, longTask: { maxMs: 90, count: 3 } },
      { key: 'wayland|2544|100', label: 'Wayland, 2544 px, 100 Hz', paint: { p95Ms: null, count: 0 }, echo: { p95Ms: 12, count: 50 }, longTask: { maxMs: null, count: 0 } }
    ]);
  });

  it('sem relatório, não há grupo', () => {
    expect(summarizeFluency([])).toEqual([]);
  });
});
