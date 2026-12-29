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

/** Projeto que abre ao entrar pelo nome do workspace: o último usado nele, se ainda existe. */
function projectToEnter(workspace: AgentWorkspaceDto): string | null {
  const last = lastProjectOf(workspace.workspaceId);
  return workspace.projects.some((project) => project.projectId === last) ? last : null;
}

export function SidebarWorkspace({ workspace, expanded, current, memory, onToggle, onSelect }: SidebarWorkspaceProps) {
  const { workspaceId, workspaceName } = workspace;
  const here = workspaceId === current.workspaceId;
  const enter = () => onSelect({ workspaceId, projectId: projectToEnter(workspace), tabId: null });
  return (
    <li className="relative">
      <WorkspaceColorEdge color={workspace.color} side="left" />
      <div className="flex h-7 items-center gap-1 pl-1 pr-1">
        <div className="flex min-w-0 flex-1 items-center rounded-md hover:bg-white/[0.05]">
          <button type="button" onClick={onToggle} aria-expanded={expanded} aria-label={`${expanded ? 'Recolher' : 'Expandir'} ${workspaceName}`} data-testid={`sidebar-expand-${workspaceId}`} className={`flex h-6 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-500 hover:text-zinc-100 ${FOCUS_RING}`}>
            {expanded ? <ChevronDown size={12} strokeWidth={1.6} /> : <ChevronRight size={12} strokeWidth={1.6} />}
          </button>
          <button type="button" disabled={workspace.projects.length === 0} onClick={here ? onToggle : enter} aria-expanded={here ? expanded : undefined} data-testid={`sidebar-workspace-${workspaceId}`} className={`min-w-0 flex-1 cursor-pointer truncate rounded-md py-1 pl-0.5 text-left font-medium text-zinc-100 disabled:cursor-default disabled:text-zinc-500 ${FOCUS_RING}`}>
            {workspaceName}
          </button>
        </div>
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
