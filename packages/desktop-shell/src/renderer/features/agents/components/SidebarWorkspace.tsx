import { type AgentWorkspaceDto, type TabMemoryDto } from '@bento/core-domain';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { FOCUS_RING, WorkspaceColorEdge, WorkspaceReminders } from '../../../shared/ui';
import { lastProjectOf } from '../model/sidebarState';
import { type AgentTarget } from '../types';
import { SidebarTabRow } from './SidebarTabRow';

export interface SidebarWorkspaceProps {
  readonly workspace: AgentWorkspaceDto;
  readonly expanded: boolean;
  readonly current: { readonly workspaceId: string; readonly projectId: string; readonly tabId: string | null };
  readonly memory: ReadonlyMap<string, TabMemoryDto>;
  readonly onToggle: () => void;
  readonly onSelect: (target: AgentTarget) => void;
}

/** Projeto que abre ao clicar no nome do workspace: o último usado nele, se ainda existe. */
function projectToEnter(workspace: AgentWorkspaceDto, currentWorkspaceId: string): string | null {
  if (workspace.workspaceId === currentWorkspaceId) {
    return null;
  }
  const last = lastProjectOf(workspace.workspaceId);
  return workspace.projects.some((project) => project.projectId === last) ? last : null;
}

export function SidebarWorkspace({ workspace, expanded, current, memory, onToggle, onSelect }: SidebarWorkspaceProps) {
  const { workspaceId, workspaceName } = workspace;
  return (
    <li className="relative">
      <WorkspaceColorEdge color={workspace.color} side="left" />
      <div className="flex h-7 items-center gap-0.5 pl-1 pr-1">
        <button type="button" onClick={onToggle} aria-expanded={expanded} aria-label={`${expanded ? 'Recolher' : 'Expandir'} ${workspaceName}`} data-testid={`sidebar-expand-${workspaceId}`} className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.09] ${FOCUS_RING}`}>
          {expanded ? <ChevronDown size={12} strokeWidth={1.6} /> : <ChevronRight size={12} strokeWidth={1.6} />}
        </button>
        <button type="button" disabled={workspace.projects.length === 0} onClick={() => onSelect({ workspaceId, projectId: projectToEnter(workspace, current.workspaceId), tabId: null })} data-testid={`sidebar-workspace-${workspaceId}`} className={`min-w-0 flex-1 cursor-pointer truncate rounded-md py-1 text-left font-medium text-zinc-100 hover:bg-white/[0.05] disabled:cursor-default disabled:text-zinc-500 ${FOCUS_RING}`}>
          {workspaceName}
        </button>
        <WorkspaceReminders workspaceId={workspaceId} workspaceName={workspaceName} reminders={workspace.reminders} testIdPrefix="sidebar-" />
      </div>
      {expanded ? (
        <ul>
          {workspace.projects.map((project) => (
            <li key={project.projectId}>
              <button type="button" onClick={() => onSelect({ workspaceId, projectId: project.projectId, tabId: null })} data-testid={`sidebar-project-${project.projectId}`} className={`flex h-6 w-full cursor-pointer items-center rounded-md pl-6 pr-2 text-left hover:bg-white/[0.05] ${project.projectId === current.projectId ? 'text-violet-300' : 'text-zinc-500'} ${FOCUS_RING}`}>
                <span className="truncate">{project.projectName}</span>
              </button>
              {project.agents.map((agent) => (
                <SidebarTabRow key={agent.tabId} agent={agent} current={agent.tabId === current.tabId} memory={memory.get(agent.tabId)} onSelect={() => onSelect({ workspaceId, projectId: project.projectId, tabId: agent.tabId })} />
              ))}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
