import { type DiagnosticLogEntry } from '../../../../shared/contracts/diagnostics-ipc';

const BACKENDS: Readonly<Record<string, string>> = { wayland: 'Wayland', xwayland: 'XWayland', x11: 'X11', native: 'Nativo' };

export interface FluencyGroup {
  readonly key: string;
  readonly label: string;
  readonly paint: { readonly p95Ms: number | null; readonly count: number };
  readonly echo: { readonly p95Ms: number | null; readonly count: number };
  readonly longTask: { readonly maxMs: number | null; readonly count: number };
}

type Details = Readonly<Record<string, unknown>>;

function numbers(reports: ReadonlyArray<Details>, field: string): number[] {
  return reports.map((report) => report[field]).filter((value): value is number => typeof value === 'number');
}

function sum(values: ReadonlyArray<number>): number {
  return values.reduce((total, value) => total + value, 0);
}

function median(values: ReadonlyArray<number>): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) {
    return null;
  }
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2);
}

function toGroup(key: string, reports: ReadonlyArray<Details>): FluencyGroup {
  const [backend = '', width = '', hz = ''] = key.split('|');
  const longest = numbers(reports, 'longTaskMaxMs');
  return {
    key,
    label: `${BACKENDS[backend] ?? backend}, ${width} px, ${hz} Hz`,
    paint: { p95Ms: median(numbers(reports, 'paintP95Ms')), count: sum(numbers(reports, 'paintN')) },
    echo: { p95Ms: median(numbers(reports, 'echoP95Ms')), count: sum(numbers(reports, 'echoN')) },
    longTask: { maxMs: longest.length > 0 ? Math.max(...longest) : null, count: sum(numbers(reports, 'longTaskN')) }
  };
}

/** "Fluidez da IDE": todos os relatórios guardados, separados por backend, largura da view e Hz. */
export function summarizeFluency(entries: ReadonlyArray<DiagnosticLogEntry>): FluencyGroup[] {
  const groups = new Map<string, Details[]>();
  for (const { scope, details } of entries) {
    if (scope !== 'fluency' || !details) {
      continue;
    }
    const key = `${String(details['backend'])}|${String(details['viewWidth'])}|${String(details['hz'])}`;
    groups.set(key, [...(groups.get(key) ?? []), details]);
  }
  return [...groups].map(([key, reports]) => toGroup(key, reports));
}
