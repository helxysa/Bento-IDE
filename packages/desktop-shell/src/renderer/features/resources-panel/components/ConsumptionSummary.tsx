import { type ConsumptionDto } from '@bento/core-domain';
import { formatBytes } from '../../resources';

export interface ConsumptionSummaryProps {
  readonly consumption: ConsumptionDto | null;
  /** A última leitura falhou: o que está na tela, se houver, é da anterior. */
  readonly consumptionFailed: boolean;
}

const NOTE = 'px-2 py-1 text-[11px]';

/** RAM do projeto por parte, e quanto o computador ainda tem. */
export function ConsumptionSummary({ consumption, consumptionFailed }: ConsumptionSummaryProps) {
  if (!consumption) {
    return consumptionFailed ? (
      <p className={`${NOTE} text-rose-300`}>Não deu para ler o consumo.</p>
    ) : (
      <p className={`${NOTE} text-zinc-500`}>Lendo o consumo…</p>
    );
  }
  return (
    <section aria-label="Memória do projeto" className="border-b border-white/[0.08] pb-1">
      <p className="px-2 py-1 text-[12px] text-zinc-100">{formatBytes(consumption.totalBytes)} de RAM neste projeto</p>
      <ul>
        {consumption.parts.map((part) => (
          <li key={part.key} className="flex gap-2 px-2 text-[11px] text-zinc-400">
            <span className="min-w-0 flex-1 truncate" title={part.label}>
              {part.label}
            </span>
            <span className="shrink-0">{part.bytes === null ? '—' : formatBytes(part.bytes)}</span>
          </li>
        ))}
      </ul>
      {consumption.dockerAvailable ? null : <p className={`${NOTE} text-zinc-500`}>Docker não respondeu: containers fora da conta.</p>}
      {consumptionFailed ? <p className={`${NOTE} text-rose-300`}>A última leitura falhou.</p> : null}
      <p className={`${NOTE} text-zinc-500`}>
        Livre no computador: {formatBytes(consumption.freeRamBytes)} de {formatBytes(consumption.ramBytes)} de RAM. O Bento em si não entra na conta.
      </p>
    </section>
  );
}
