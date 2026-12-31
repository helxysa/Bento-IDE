import { ChevronsRight } from 'lucide-react';
import { type ServerDto, type ServersDto } from '@bento/core-domain';
import { formatBytes } from '../../resources';
import { sortServers, usedBytes } from '../model/panelItems';
import { TOGGLE_BUTTON } from './panelStyles';
import { ServerRow, type ServerRowProps } from './ServerRow';

export interface ServersListProps extends Pick<ServerRowProps, 'activeTabId' | 'color' | 'onShowTab' | 'onToggle' | 'onRestart' | 'onForget' | 'onOpenTerminal' | 'onToggleExpanded'> {
  readonly list: ServersDto | null;
  /** A última leitura falhou: o que está na tela pode estar velho. */
  readonly failed: boolean;
  readonly errors: Readonly<Record<ServerDto['id'], string>>;
  /** Servidores com as abas escondidas (vale enquanto a tela está aberta). */
  readonly collapsed: ReadonlySet<string>;
  readonly onCollapse: () => void;
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Conteúdo do painel aberto. */
export function ServersList({ list, failed, errors, collapsed, onCollapse, ...row }: ServersListProps) {
  const items = sortServers(list?.items ?? [], row.activeTabId);
  const title = ['Servidores', list?.projectName].filter(Boolean).join(' · ');
  return (
    <>
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-white/[0.08] pl-3 pr-1.5">
        <h2 className="min-w-0 flex-1 truncate font-medium text-zinc-100">
          {title}
        </h2>
        <button type="button" className={TOGGLE_BUTTON} aria-label="Recolher o painel de servidores" onClick={onCollapse}>
          <ChevronsRight size={12} strokeWidth={1.6} />
        </button>
      </header>
      {failed ? <StaleNote list={list} /> : null}
      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {items.map((item) => (
          <ServerRow key={item.id} item={item} error={errors[item.id]} expanded={!collapsed.has(item.id)} {...row} />
        ))}
      </ul>
      {list?.ok && items.length === 0 ? <p className="px-3 py-2 text-zinc-500">Nenhum servidor neste projeto.</p> : null}
      {list?.ok ? <MemoryFooter freeBytes={list.freeBytes} usedBytes={usedBytes(items)} /> : null}
    </>
  );
}

function StaleNote({ list }: { readonly list: ServersDto | null }) {
  return <p className="px-3 py-1 text-rose-300">{list ? `Não sei o que mudou depois das ${timeOf(list.readAt)}.` : 'Não deu para conferir.'}</p>;
}

function MemoryFooter({ usedBytes, freeBytes }: { readonly usedBytes: number; readonly freeBytes: number }) {
  return (
    <p className="shrink-0 border-t border-white/[0.08] px-3 py-2 text-zinc-500">
      {formatBytes(usedBytes)} em uso · {formatBytes(freeBytes)} livres
    </p>
  );
}
