import { useState } from 'react';
import { ChevronDown, ChevronRight, MoreHorizontal, Power } from 'lucide-react';
import { type ServerDto } from '@bento/core-domain';
import { FOCUS_RING, WORKSPACE_COLOR_TONES, workspaceTone } from '../../../shared/ui';
import { formatBytes } from '../../resources';
import { copyText, itemHint } from '../model/panelItems';
import { ROW_BUTTON } from './panelStyles';

export interface ServerRowProps {
  readonly item: ServerDto;
  readonly activeTabId: string | null;
  /** Cor do workspace: marca a aba aberta, como na lateral. */
  readonly color: string | null;
  /** Falha do último comando neste item. */
  readonly error: string | undefined;
  readonly expanded: boolean;
  readonly onToggleExpanded: (id: string) => void;
  readonly onShowTab: (tabId: string) => void;
  /** Liga o desligado, desliga o ligado. */
  readonly onToggle: (item: ServerDto) => void;
  readonly onRestart: (item: ServerDto) => void;
  readonly onForget: (item: ServerDto) => void;
  readonly onOpenTerminal: (item: ServerDto) => void;
}

const DOTS = { ligado: 'bg-emerald-400', ligando: 'bg-amber-300', falhou: 'bg-rose-300', desligado: 'bg-zinc-600' } as const;

export function ServerRow(props: ServerRowProps) {
  const { item, expanded } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <li className="border-b border-white/[0.08] px-1.5">
      <RowTitle {...props} menuOpen={menuOpen} onMenu={() => setMenuOpen((value) => !value)} />
      {expanded ? <RowTabs {...props} /> : null}
      <RowNote item={item} error={props.error} onOpenTerminal={props.onOpenTerminal} />
      {menuOpen ? <RowMenu {...props} onDone={() => setMenuOpen(false)} /> : null}
    </li>
  );
}

function RowTitle({ item, activeTabId, expanded, onToggle, onToggleExpanded, menuOpen, onMenu }: ServerRowProps & { readonly menuOpen: boolean; readonly onMenu: () => void }) {
  const canToggle = item.state !== 'ligando' && (item.pid !== null || item.canStart);
  const verb = item.pid !== null ? 'Desligar' : 'Ligar';
  const hint = itemHint(item, activeTabId, item.memoryBytes > 0 ? formatBytes(item.memoryBytes) : '');
  return (
    <div className="flex h-8 items-center">
      <span aria-hidden className={`ml-1 h-1.5 w-1.5 shrink-0 rounded-full ${DOTS[item.state]}`} />
      <span className="min-w-0 flex-1 truncate pl-2 font-medium text-zinc-100" title={hint}>
        {item.title}
      </span>
      <span className="shrink-0 text-zinc-500">{item.ports.map((port) => `:${port}`).join(' ')}</span>
      {canToggle ? (
        <button type="button" className={ROW_BUTTON} aria-label={`${verb} ${item.title}`} title={verb} onClick={() => onToggle(item)}>
          <Power size={12} strokeWidth={1.6} />
        </button>
      ) : null}
      <button type="button" className={ROW_BUTTON} aria-label={`Mais de ${item.title}`} aria-expanded={menuOpen} onClick={onMenu}>
        <MoreHorizontal size={12} strokeWidth={1.6} />
      </button>
      <button type="button" className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-500 hover:text-zinc-100 ${FOCUS_RING}`} aria-label={`${expanded ? 'Recolher' : 'Expandir'} ${item.title}`} aria-expanded={expanded} onClick={() => onToggleExpanded(item.id)}>
        {expanded ? <ChevronDown size={12} strokeWidth={1.6} /> : <ChevronRight size={12} strokeWidth={1.6} />}
      </button>
    </div>
  );
}

/** As abas que usam o servidor, como as linhas de aba da lateral. */
function RowTabs({ item, activeTabId, color, onShowTab }: ServerRowProps) {
  const accent = workspaceTone(color) ?? WORKSPACE_COLOR_TONES.violeta;
  if (item.tabs.length === 0) {
    return <p className="pb-1.5 pl-[18px] text-zinc-500">sem aba</p>;
  }
  return (
    <>
      {item.tabs.map((tab) => {
        const current = tab.id === activeTabId;
        return (
          <button key={tab.id} type="button" onClick={() => onShowTab(tab.id)} {...(current ? { 'aria-current': 'page' as const } : {})} className={`relative flex h-8 w-full cursor-pointer items-center rounded-md pl-[18px] pr-2 text-left ${current ? `${accent.tint} text-zinc-100` : 'text-zinc-400 hover:bg-white/[0.05]'} ${FOCUS_RING}`}>
            {current ? <span aria-hidden className={`absolute left-2 h-3.5 w-[3px] rounded-full ${accent.line}`} /> : null}
            <span className="truncate">{tab.title}</span>
          </button>
        );
      })}
    </>
  );
}

/** "ligando…", o motivo (sem receita, falha ao ligar ou do último comando) e, se falhou, o terminal. */
function RowNote({ item, error, onOpenTerminal }: Pick<ServerRowProps, 'item' | 'error' | 'onOpenTerminal'>) {
  const note = error || item.reason || (item.state === 'ligando' ? 'ligando…' : null);
  const bad = Boolean(error) || item.state === 'falhou';
  return (
    <>
      {note ? <p className={`pb-1 pl-3.5 ${bad ? 'text-rose-300' : 'text-zinc-500'}`}>{note}</p> : null}
      {item.state === 'falhou' && item.tabs.length > 0 ? (
        <button type="button" className="mb-1 ml-3.5 text-violet-300 hover:underline" onClick={() => onOpenTerminal(item)}>
          Abrir terminal
        </button>
      ) : null}
    </>
  );
}

/** O que o menu oferece para este servidor. */
export function menuEntries(item: ServerDto): Array<'Copiar' | 'Reiniciar' | 'Tirar da lista'> {
  const running = item.pid !== null;
  return [
    'Copiar',
    ...(running && item.canStart && item.state !== 'ligando' ? (['Reiniciar'] as const) : []),
    ...(running ? [] : (['Tirar da lista'] as const))
  ];
}

function RowMenu({ item, onRestart, onForget, onDone }: ServerRowProps & { readonly onDone: () => void }) {
  const run = {
    Copiar: () => void navigator.clipboard.writeText(copyText(item)),
    Reiniciar: () => onRestart(item),
    'Tirar da lista': () => onForget(item)
  };
  return (
    <div className="flex gap-2 pb-1.5 pl-3.5">
      {menuEntries(item).map((label) => (
        <button
          key={label}
          type="button"
          className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-zinc-300 hover:bg-white/[0.09]"
          onClick={() => {
            run[label]();
            onDone();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
