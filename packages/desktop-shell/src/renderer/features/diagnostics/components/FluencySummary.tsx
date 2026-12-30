import { type DiagnosticLogEntry } from '../../../../shared/contracts/diagnostics-ipc';
import { formatMs } from './sessionTimings';
import { summarizeFluency, type FluencyGroup } from './fluencySummary';

function cells(group: FluencyGroup): ReadonlyArray<readonly [string, string]> {
  const value = (ms: number | null, count: number) => `${ms === null ? 'poucas amostras' : formatMs(ms)} (${count})`;
  return [
    ['Da tecla ao quadro da IDE (p95)', value(group.paint.p95Ms, group.paint.count)],
    ['Eco no terminal (p95, aproximado)', value(group.echo.p95Ms, group.echo.count)],
    ['Maior travamento da IDE', group.longTask.maxMs === null ? 'nenhum' : value(group.longTask.maxMs, group.longTask.count)]
  ];
}

/** Resumo "Fluidez da IDE" no topo dos logs (some quando ainda não há relatório). */
export function FluencySummary({ entries }: { readonly entries: ReadonlyArray<DiagnosticLogEntry> }) {
  const groups = summarizeFluency(entries);
  if (groups.length === 0) {
    return null;
  }
  return (
    <section data-testid="diagnostics-fluency" className="mb-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
      <h3 className="text-[11px] font-semibold text-zinc-200">Fluidez da IDE</h3>
      {groups.map((group) => (
        <div key={group.key} className="mt-2">
          <p className="text-[11px] text-zinc-500">{group.label}</p>
          <ul className="mt-1 space-y-1">
            {cells(group).map(([label, text]) => (
              <li key={label} className="flex items-center gap-3 text-[11px]">
                <span className="flex-1 text-zinc-300">{label}</span>
                <span className="font-mono text-zinc-100">{text}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
