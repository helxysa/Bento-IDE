import { ChevronRight } from 'lucide-react';
import { type ServerDto, type ServersDto } from '@bento/core-domain';
import { sortServers } from '../model/panelItems';
import { ConsumptionSummary, type ConsumptionSummaryProps } from './ConsumptionSummary';
import { PANEL_BUTTON, ServerRow, type ServerRowProps } from './ServerRow';

export interface ServersListProps extends ConsumptionSummaryProps, Pick<ServerRowProps, 'activeTabId' | 'onToggle' | 'onRestart' | 'onForget' | 'onOpenTerminal'> {
  readonly list: ServersDto | null;
  /** A última leitura falhou: o que está na tela pode estar velho. */
  readonly failed: boolean;
  readonly errors: Readonly<Record<ServerDto['id'], string>>;
  readonly onCollapse: () => void;
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Conteúdo do painel aberto. */
export function ServersList({ list, failed, errors, onCollapse, consumption, consumptionFailed, ...row }: ServersListProps) {
  const items = sortServers(list?.items ?? [], row.activeTabId);
  return (
    <>
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-white/[0.08] bg-[#1b1d23] px-2">
        <h2 className="min-w-0 flex-1 truncate text-[12px] font-medium text-zinc-100">
          Consumo{list?.projectName ? ` · ${list.projectName}` : ''}
        </h2>
        <button type="button" className={PANEL_BUTTON} aria-label="Recolher o painel de consumo" onClick={onCollapse}>
          <ChevronRight size={12} strokeWidth={1.6} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ConsumptionSummary consumption={consumption} consumptionFailed={consumptionFailed} />
        {failed ? (
          <p className="px-2 py-1 text-[11px] text-rose-300">{list ? `Não sei o que mudou depois das ${timeOf(list.readAt)}.` : 'Não deu para conferir.'}</p>
        ) : null}
        <h3 className="px-2 pt-2 text-[11px] font-medium text-zinc-400">Servidores</h3>
        <ul>
          {items.map((item) => (
            <ServerRow key={item.id} item={item} error={errors[item.id]} {...row} />
          ))}
        </ul>
        {list?.ok && items.length === 0 ? <p className="p-2 text-[11px] text-zinc-500">Nenhum servidor neste projeto.</p> : null}
      </div>
    </>
  );
}
