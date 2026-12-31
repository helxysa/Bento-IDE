import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { type ServersDto } from '@bento/core-domain';
import { ConfirmDialog, useCoverView, useResizeFromRight } from '../../../shared/ui';
import { useConsumption } from '../hooks/useConsumption';
import { PANEL_LIMITS, usePanelWidth } from '../hooks/usePanelWidth';
import { type PendingAction, useServerActions } from '../hooks/useServerActions';
import { useServersList } from '../hooks/useServersList';
import { PANEL_BUTTON } from './ServerRow';
import { ServersList } from './ServersList';

export interface ServersPanelProps {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly activeTabId: string | null;
  readonly tabsKey: string;
  /** Largura que o chat ocupa na mesma área. */
  readonly takenPx: number;
  /** Espaço que o painel pede à direita, para a view do editor encolher. */
  readonly onInset: (widthPx: number) => void;
  /** Vai para a aba dona. */
  readonly onShowTab: (tabId: string) => Promise<void>;
}

/** Faixa à direita com a memória e os servidores do projeto. */
export function ServersPanel({ workspaceId, projectId, activeTabId, tabsKey, takenPx, onInset, onShowTab }: ServersPanelProps) {
  const { rootRef, open, overlay, widthPx, setOpen, setWidth } = usePanelWidth(onInset, takenPx);
  const [paused, setPaused] = useState(false);
  const { list, failed, refresh } = useServersList({ workspaceId, projectId, open, tabsKey, paused });
  const changes = `${tabsKey}|${list?.items.map((item) => `${item.id}:${item.state}`).join()}`;
  const usage = useConsumption(workspaceId, projectId, open, changes);
  const actions = useServerActions(list, { activeTabId, refresh, onShowTab });
  const startResize = useResizeFromRight(PANEL_LIMITS, setWidth);
  const confirming = actions.pending !== null;
  useCoverView(confirming);
  useEffect(() => setPaused(confirming), [confirming]);

  return (
    <div ref={rootRef} className="relative flex h-full shrink-0">
      {overlay ? <div aria-hidden className="fixed inset-0 z-10" onClick={() => setOpen(false)} /> : null}
      {!open || overlay ? <CollapsedStrip list={list} failed={failed} onExpand={() => setOpen(true)} /> : null}
      {open ? (
        <aside
          aria-label="Consumo do projeto"
          style={{ width: `${widthPx}px` }}
          className={`flex h-full flex-col border-l border-white/[0.08] bg-[#181a1f] ${overlay ? 'absolute inset-y-0 right-0 z-20' : 'relative'}`}
        >
          <div role="separator" aria-orientation="vertical" aria-label="Redimensionar o painel de consumo" onMouseDown={startResize} className="absolute inset-y-0 -left-0.5 z-10 w-1.5 cursor-col-resize hover:bg-violet-400/40" />
          <ServersList
            {...usage}
            list={list}
            failed={failed}
            activeTabId={activeTabId}
            errors={actions.errors}
            onToggle={actions.toggle}
            onRestart={actions.restart}
            onForget={actions.forget}
            onOpenTerminal={actions.openTerminal}
            onCollapse={() => setOpen(false)}
          />
        </aside>
      ) : null}
      <ConfirmServerAction pending={actions.pending} onConfirm={actions.confirm} onCancel={actions.cancel} />
    </div>
  );
}

function CollapsedStrip({ list, failed, onExpand }: { readonly list: ServersDto | null; readonly failed: boolean; readonly onExpand: () => void }) {
  const count = list?.items.filter((item) => item.pid !== null).length ?? 0;
  const unseen = list?.items.some((item) => item.unseen) ?? false;
  return (
    <div className="flex h-full w-8 flex-col items-center gap-1 border-l border-white/[0.08] bg-[#1b1d23] pt-1.5">
      <button type="button" className={`relative ${PANEL_BUTTON}`} aria-label="Abrir o painel de consumo" title={stripHint(list, count, failed)} onClick={onExpand}>
        <ChevronLeft size={12} strokeWidth={1.6} />
        {unseen ? <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-violet-300" /> : null}
      </button>
      {count > 0 ? <span className="text-[11px] text-zinc-500">{count}</span> : null}
    </div>
  );
}

function stripHint(list: ServersDto | null, count: number, failed: boolean): string {
  if (!list) {
    return failed ? 'Consumo: não deu para conferir' : 'Consumo';
  }
  const time = new Date(list.readAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `Consumo: ${count} ${count === 1 ? 'servidor ligado' : 'servidores ligados'} às ${time}${failed ? ' (a última leitura falhou)' : ''}`;
}

function ConfirmServerAction({ pending, onConfirm, onCancel }: { readonly pending: PendingAction | null; readonly onConfirm: () => void; readonly onCancel: () => void }) {
  const tabs = pending?.item.tabs.map((tab) => tab.title).join(', ');
  const verb = pending?.kind === 'restart' ? 'Reiniciar' : 'Desligar';
  return (
    <ConfirmDialog
      open={pending !== null}
      title={`${verb} "${pending?.item.title ?? ''}"?`}
      description={pending?.item.orphan || !tabs ? 'A aba que subiu este servidor já fechou ou não foi identificada.' : `Usado por ${tabs}.`}
      confirmLabel={verb}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
