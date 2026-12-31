import { useState } from 'react';
import { ChevronsLeft, ChevronsRight, Plus } from 'lucide-react';
import { FOCUS_RING, HIT_AREA_ICON } from '../../../shared/ui';
import { useAgentsOverview } from '../hooks/useAgentsOverview';
import { useTabsMemory } from '../hooks/useTabsMemory';
import { useExpandedWorkspaces, useSidebarShown } from '../hooks/useSidebar';
import { newTabFromField } from '../model/newTabFromField';
import { isExpanded, sidebarTarget } from '../model/sidebarState';
import { type AgentTarget } from '../types';
import { SidebarWorkspace, type SidebarWorkspaceProps } from './SidebarWorkspace';
import { useSidebarTabs } from '../hooks/useSidebarTabs';
import { type SidebarTabActions } from './SidebarTabRow';

export interface WorkspaceSidebarProps {
  readonly current: SidebarWorkspaceProps['current'];
  /** Muda quando uma aba nasce, é renomeada ou fecha: a lista é refeita na hora. */
  readonly tabsKey: string;
  readonly onSelect: (target: AgentTarget) => void;
  readonly onNewWorkspace: () => void;
  readonly onShowAll: () => void;
  readonly actions: SidebarTabActions;
}

const REFRESH_MS = 5000;
const ICON = `${HIT_AREA_ICON} flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100 ${FOCUS_RING}`;
const SHELL = 'flex shrink-0 flex-col border-r border-white/[0.08] bg-[#1b1d23] text-[11px]';

/** Lateral de Workspaces: workspace › projeto › aba, para navegar sem sair da tela. */
export function WorkspaceSidebar({ current, tabsKey, onSelect, onNewWorkspace, onShowAll, actions }: WorkspaceSidebarProps) {
  const { shown, toggle } = useSidebarShown();
  const tabs = useSidebarTabs(actions);
  const { overview, error } = useAgentsOverview(shown, REFRESH_MS, `${tabsKey}|${tabs.revision}`);
  const [hovering, setHovering] = useState(false);
  const memory = useTabsMemory(shown && hovering);
  const setWorkspaceExpanded = useExpandedWorkspaces(current.workspaceId, current.projectId);
  const add = (workspaceId: string) => {
    setWorkspaceExpanded(workspaceId, true);
    tabs.setAddingIn(workspaceId);
  };
  const create = (workspaceId: string, projectId: string, name: string | null) => {
    tabs.setAddingIn(null);
    if (newTabFromField(projectId, name)) {
      select({ workspaceId, projectId, tabId: null });
    }
  };
  const select = (click: AgentTarget) => {
    const target = sidebarTarget(click, current);
    if (target) {
      onSelect(target);
    }
  };

  if (!shown) {
    return (
      <nav aria-label="Workspaces" data-testid="workspace-sidebar" className={`${SHELL} w-7 items-center pt-1.5`}>
        <button type="button" onClick={toggle} aria-label="Abrir a lateral" title="Abrir a lateral" data-testid="toggle-sidebar" className={ICON}><ChevronsRight size={12} strokeWidth={1.6} /></button>
      </nav>
    );
  }
  return (
    <nav aria-label="Workspaces" data-testid="workspace-sidebar" onPointerEnter={() => setHovering(true)} onPointerLeave={() => setHovering(false)} className={`${SHELL} w-56`}>
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-white/[0.08] pl-3 pr-1.5">
        <span className="flex-1 font-medium text-zinc-100">Workspaces</span>
        <button type="button" onClick={onNewWorkspace} aria-label="Nova workspace" title="Nova workspace" data-testid="sidebar-new-workspace" className={ICON}><Plus size={12} strokeWidth={1.6} /></button>
        <button type="button" onClick={toggle} aria-label="Encolher a lateral" title="Encolher a lateral" data-testid="toggle-sidebar" className={ICON}><ChevronsLeft size={12} strokeWidth={1.6} /></button>
      </div>
      {error ? <p role="alert" className="px-3 py-1 text-rose-300">{error}</p> : null}
      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {overview?.workspaces.map((workspace) => (
          <SidebarWorkspace key={workspace.workspaceId} workspace={workspace} expanded={isExpanded(workspace.workspaceId)} current={current} memory={memory} onToggle={() => setWorkspaceExpanded(workspace.workspaceId, !isExpanded(workspace.workspaceId))} onSelect={select} actions={tabs.actions} adding={tabs.addingIn === workspace.workspaceId} onAdd={() => add(workspace.workspaceId)} onCreate={(projectId, name) => create(workspace.workspaceId, projectId, name)} />
        ))}
      </ul>
      <button type="button" onClick={onShowAll} data-testid="sidebar-show-all" className={`h-8 shrink-0 cursor-pointer border-t border-white/[0.08] pl-3 text-left text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-100 ${FOCUS_RING}`}>Ver todos</button>
    </nav>
  );
}
