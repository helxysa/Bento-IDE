import { useState } from 'react';
import { MoreHorizontal, Power } from 'lucide-react';
import { type ServerDto } from '@bento/core-domain';
import { FOCUS_RING } from '../../../shared/ui';
import { formatBytes } from '../../resources';
import { copyText, tabsLabel } from '../model/panelItems';

export interface ServerRowProps {
  readonly item: ServerDto;
  readonly activeTabId: string | null;
  /** Falha do último comando neste item. */
  readonly error: string | undefined;
  /** Liga o desligado, desliga o ligado. */
  readonly onToggle: (item: ServerDto) => void;
  readonly onRestart: (item: ServerDto) => void;
  readonly onForget: (item: ServerDto) => void;
  readonly onOpenTerminal: (item: ServerDto) => void;
}

const DOTS = { ligado: 'bg-emerald-400', ligando: 'bg-amber-300', falhou: 'bg-rose-300', desligado: 'bg-zinc-600' } as const;

export const PANEL_BUTTON = `flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-200 ${FOCUS_RING}`;

export function ServerRow(props: ServerRowProps) {
  const { item, activeTabId } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const detail = item.state === 'ligando' ? 'ligando…' : `${item.name} · ${tabsLabel(item, activeTabId)}`;
  return (
    <li className="border-b border-white/[0.08] px-2 py-1.5">
      <RowTitle item={item} onToggle={props.onToggle} menuOpen={menuOpen} onMenu={() => setMenuOpen((value) => !value)} />
      <div className="flex gap-2 pl-3.5 text-[11px] text-zinc-500">
        <span className="min-w-0 flex-1 truncate">{detail}</span>
        {item.memoryBytes > 0 ? <span className="shrink-0">{formatBytes(item.memoryBytes)}</span> : null}
      </div>
      <RowNote item={item} error={props.error} onOpenTerminal={props.onOpenTerminal} />
      {menuOpen ? <RowMenu {...props} onDone={() => setMenuOpen(false)} /> : null}
    </li>
  );
}

interface RowTitleProps extends Pick<ServerRowProps, 'item' | 'onToggle'> {
  readonly menuOpen: boolean;
  readonly onMenu: () => void;
}

function RowTitle({ item, onToggle, menuOpen, onMenu }: RowTitleProps) {
  const running = item.pid !== null;
  const canToggle = item.state !== 'ligando' && (running || item.canStart);
  const verb = running ? 'Desligar' : 'Ligar';
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOTS[item.state]}`} />
      <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-zinc-100" title={item.folder}>
        {item.title}
      </span>
      <span className="shrink-0 text-[11px] text-zinc-400">{item.ports.map((port) => `:${port}`).join(' ')}</span>
      {canToggle ? (
        <button type="button" className={PANEL_BUTTON} aria-label={`${verb} ${item.title}`} title={verb} onClick={() => onToggle(item)}>
          <Power size={12} strokeWidth={1.6} />
        </button>
      ) : null}
      <button type="button" className={PANEL_BUTTON} aria-label={`Mais de ${item.title}`} aria-expanded={menuOpen} onClick={onMenu}>
        <MoreHorizontal size={12} strokeWidth={1.6} />
      </button>
    </div>
  );
}

/** Motivo (sem receita, falha ao ligar ou do último comando) e, se falhou, o terminal. */
function RowNote({ item, error, onOpenTerminal }: Pick<ServerRowProps, 'item' | 'error' | 'onOpenTerminal'>) {
  const note = error || item.reason;
  const bad = Boolean(error) || item.state === 'falhou';
  return (
    <>
      {note ? <p className={`pl-3.5 text-[11px] ${bad ? 'text-rose-300' : 'text-zinc-500'}`}>{note}</p> : null}
      {item.state === 'falhou' && item.tabs.length > 0 ? (
        <button type="button" className="ml-3.5 text-[11px] text-violet-300 hover:underline" onClick={() => onOpenTerminal(item)}>
          Abrir terminal
        </button>
      ) : null}
    </>
  );
}

function RowMenu({ item, onRestart, onForget, onDone }: ServerRowProps & { readonly onDone: () => void }) {
  const running = item.pid !== null;
  const entries = [
    { label: 'Copiar', shown: true, run: () => void navigator.clipboard.writeText(copyText(item)) },
    { label: 'Reiniciar', shown: running && item.canStart && item.state !== 'ligando', run: () => onRestart(item) },
    { label: 'Tirar da lista', shown: !running, run: () => onForget(item) }
  ];
  return (
    <div className="mt-1 flex gap-2 pl-3.5">
      {entries
        .filter((entry) => entry.shown)
        .map((entry) => (
          <button
            key={entry.label}
            type="button"
            className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-zinc-300 hover:bg-white/[0.09]"
            onClick={() => {
              entry.run();
              onDone();
            }}
          >
            {entry.label}
          </button>
        ))}
    </div>
  );
}
