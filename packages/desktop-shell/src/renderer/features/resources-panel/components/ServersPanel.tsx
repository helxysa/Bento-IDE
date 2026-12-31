import { useEffect, useState } from 'react';
import { ConfirmDialog, useCoverView } from '../../../shared/ui';
import { usePanelWidth } from '../hooks/usePanelWidth';
import { type PendingAction, useServerActions } from '../hooks/useServerActions';
import { useServersList } from '../hooks/useServersList';
import { confirmText } from '../model/panelItems';
import { CollapsedStrip } from './CollapsedStrip';
import { ServersList } from './ServersList';

export interface ServersPanelProps {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly activeTabId: string | null;
  readonly tabsKey: string;
  /** Cor do workspace, para marcar a aba aberta. */
  readonly color: string | undefined;
  /** Largura que o chat ocupa na mesma área. */
  readonly takenPx: number;
  /** Espaço que o painel pede à direita, para a view do editor encolher. */
  readonly onInset: (widthPx: number) => void;
  /** Vai para a aba dona. */
  readonly onShowTab: (tabId: string) => Promise<void>;
}

/** Faixa à direita com os servidores do projeto. */
export function ServersPanel({ workspaceId, projectId, activeTabId, tabsKey, color, takenPx, onInset, onShowTab }: ServersPanelProps) {
  const { rootRef, open, overlay, setOpen } = usePanelWidth(onInset, takenPx);
  const [collapsed, toggleExpanded] = useCollapsed();
  const [paused, setPaused] = useState(false);
  const { list, failed, refresh } = useServersList({ workspaceId, projectId, open, tabsKey, paused });
  const actions = useServerActions(list, { activeTabId, refresh, onShowTab });
  const confirming = actions.pending !== null;
  useCoverView(confirming);
  useEffect(() => setPaused(confirming), [confirming]);

  return (
    <div ref={rootRef} className="relative flex h-full shrink-0">
      {overlay ? <div aria-hidden className="fixed inset-0 z-10" onClick={() => setOpen(false)} /> : null}
      {!open || overlay ? <CollapsedStrip list={list} failed={failed} onExpand={() => setOpen(true)} /> : null}
      {open ? (
        <aside
          aria-label="Servidores"
          className={`flex h-full w-56 flex-col border-l border-white/[0.08] bg-barra text-[11px] ${overlay ? 'absolute inset-y-0 right-0 z-20' : 'relative'}`}
        >
          <ServersList
            list={list}
            failed={failed}
            activeTabId={activeTabId}
            color={color ?? null}
            collapsed={collapsed}
            onToggleExpanded={toggleExpanded}
            onShowTab={(tabId) => void onShowTab(tabId)}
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

/** Quais servidores estão com as abas escondidas. */
function useCollapsed() {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setCollapsed((current) => new Set(current.has(id) ? [...current].filter((item) => item !== id) : [...current, id]));
  return [collapsed, toggle] as const;
}

function ConfirmServerAction({ pending, onConfirm, onCancel }: { readonly pending: PendingAction | null; readonly onConfirm: () => void; readonly onCancel: () => void }) {
  return <ConfirmDialog open={pending !== null} {...confirmText(pending)} onConfirm={onConfirm} onCancel={onCancel} />;
}
