import { ChevronsLeft } from 'lucide-react';
import { type ServersDto } from '@bento/core-domain';
import { TOGGLE_BUTTON } from './panelStyles';

/** Painel encolhido: botão de abrir, quantos estão ligados e a marca de item novo. */
export function CollapsedStrip({ list, failed, onExpand }: { readonly list: ServersDto | null; readonly failed: boolean; readonly onExpand: () => void }) {
  const count = list?.items.filter((item) => item.pid !== null).length ?? 0;
  const unseen = list?.items.some((item) => item.unseen) ?? false;
  return (
    <div className="flex h-full w-7 flex-col items-center gap-1 border-l border-white/[0.08] bg-barra pt-1.5 text-[11px]">
      <button type="button" className={TOGGLE_BUTTON} aria-label="Abrir o painel de servidores" title={stripHint(list, count, failed)} onClick={onExpand}>
        <ChevronsLeft size={12} strokeWidth={1.6} />
        {unseen ? <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-violet-300" /> : null}
      </button>
      {count > 0 ? <span className="text-zinc-500">{count}</span> : null}
    </div>
  );
}

function stripHint(list: ServersDto | null, count: number, failed: boolean): string {
  if (!list) {
    return failed ? 'Servidores: não deu para conferir' : 'Servidores';
  }
  const time = new Date(list.readAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `Servidores: ${count} ligados às ${time}${failed ? ' (a última leitura falhou)' : ''}`;
}
