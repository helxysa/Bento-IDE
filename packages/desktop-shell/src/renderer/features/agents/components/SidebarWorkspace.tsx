import { type AgentWorkspaceDto, type TabMemoryDto } from '@bento/core-domain';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { FOCUS_RING, TabNameInput, WORKSPACE_COLOR_TONES, WorkspaceReminders, workspaceTone } from '../../../shared/ui';
import { lastProjectOf } from '../model/sidebarState';
import { type AgentTarget } from '../types';
import { SidebarProject } from './SidebarProject';
import { type SidebarAccent, type SidebarTabActions } from './SidebarTabRow';
import { SIDEBAR_INPUT } from './sidebarInput';

export interface SidebarWorkspaceProps {
  readonly workspace: AgentWorkspaceDto;
  readonly expanded: boolean;
  readonly current: { readonly workspaceId: string; readonly projectId: string; readonly tabId: string | null };
  readonly memory: ReadonlyMap<string, TabMemoryDto>;
  readonly onToggle: () => void;
  readonly onSelect: (target: AgentTarget) => void;
  readonly actions: SidebarTabActions;
  /** Campo "Nome da aba" aberto neste workspace. */
  readonly adding: boolean;
  readonly onAdd: () => void;
  /** null = desistiu; `projectId` é onde a aba nasce. */
  readonly onCreate: (projectId: string, name: string | null) => void;
}

/** Projeto que abre ao entrar pelo nome do workspace: o último usado nele, se ainda existe. */
function projectToEnter(workspace: AgentWorkspaceDto): string | null {
  const last = lastProjectOf(workspace.workspaceId);
  return workspace.projects.some((project) => project.projectId === last) ? last : null;
}

/** Onde o "+" cria: a pasta atual; em outro workspace, a última usada ou a primeira. */
function projectForNewTab(workspace: AgentWorkspaceDto, current: SidebarWorkspaceProps['current']) {
  const wanted = workspace.workspaceId === current.workspaceId ? current.projectId : projectToEnter(workspace);
  return workspace.projects.find((project) => project.projectId === wanted) ?? workspace.projects[0];
}

function AddTabButton({ workspace, onAdd }: Pick<SidebarWorkspaceProps, 'workspace' | 'onAdd'>) {
  return (
    <button type="button" disabled={workspace.projects.length === 0} onClick={onAdd} aria-label={`Nova aba em ${workspace.workspaceName}`} title="Nova aba" data-testid={`sidebar-new-tab-${workspace.workspaceId}`} className={`flex h-8 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100 disabled:cursor-default disabled:opacity-40 ${FOCUS_RING}`}>
      <Plus size={12} strokeWidth={1.6} />
    </button>
  );
}

function NewTabField({ workspace, current, onCreate }: Pick<SidebarWorkspaceProps, 'workspace' | 'current' | 'onCreate'>) {
  const target = projectForNewTab(workspace, current);
  if (!target) {
    return null;
  }
  const where = workspace.projects.length > 1 ? ` em ${target.projectName}` : '';
  return (
    <li className="flex h-8 items-center pl-[42px] pr-2">
      {/* Só Enter cria: a pré-carga por hover tira o foco por um instante. */}
      <TabNameInput initial="" label={`Nome da aba nova${where}`} placeholder={`Nome da aba${where}`} testId={`sidebar-new-tab-name-${workspace.workspaceId}`} className={SIDEBAR_INPUT} confirmOnBlur={false} onDone={(name) => onCreate(target.projectId, name)} />
    </li>
  );
}

/** A aba atual está à vista: senão é a linha do workspace que diz onde a pessoa está. */
function currentInView(workspace: AgentWorkspaceDto, current: SidebarWorkspaceProps['current']): boolean {
  const grouped = workspace.projects.length > 1;
  return workspace.projects.some((project) =>
    project.agents.some((agent) => agent.tabId === current.tabId) || (grouped && project.agents.length === 0 && project.projectId === current.projectId));
}

function ArrowButton({ workspaceId, workspaceName, expanded, onToggle }: { readonly workspaceId: string; readonly workspaceName: string; readonly expanded: boolean; readonly onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={expanded} aria-label={`${expanded ? 'Recolher' : 'Expandir'} ${workspaceName}`} data-testid={`sidebar-expand-${workspaceId}`} className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-end rounded-md text-zinc-500 hover:text-zinc-100 ${FOCUS_RING}`}>
      {expanded ? <ChevronDown size={12} strokeWidth={1.6} /> : <ChevronRight size={12} strokeWidth={1.6} />}
    </button>
  );
}

type WorkspaceTabsProps = Pick<SidebarWorkspaceProps, 'workspace' | 'current' | 'memory' | 'actions' | 'adding' | 'onCreate' | 'onSelect'> & { readonly accent: SidebarAccent };

function WorkspaceTabs({ workspace, current, memory, actions, accent, adding, onCreate, onSelect }: WorkspaceTabsProps) {
  const { workspaceId } = workspace;
  const here = workspaceId === current.workspaceId;
  return (
    <ul>
      {workspace.projects.map((project) => (
        <SidebarProject actions={actions} key={project.projectId} project={project} grouped={workspace.projects.length > 1} currentProject={here && project.projectId === current.projectId} currentTabId={current.tabId} accent={accent} memory={memory} onSelect={(tabId) => onSelect({ workspaceId, projectId: project.projectId, tabId })} />
      ))}
      {adding ? <NewTabField workspace={workspace} current={current} onCreate={onCreate} /> : null}
    </ul>
  );
}

export function SidebarWorkspace({ workspace, expanded, current, memory, onToggle, onSelect, actions, adding, onAdd, onCreate }: SidebarWorkspaceProps) {
  const { workspaceId, workspaceName } = workspace;
  const here = workspaceId === current.workspaceId;
  const enter = () => onSelect({ workspaceId, projectId: projectToEnter(workspace), tabId: null });
  const tone = workspaceTone(workspace.color);
  const accent = tone ?? WORKSPACE_COLOR_TONES.violeta;
  const rowCurrent = here && !(expanded && currentInView(workspace, current));
  return (
    <li className="px-1.5">
      <div className="group/row flex h-8 items-center gap-1">
        <div {...(rowCurrent ? { 'data-testid': 'sidebar-current-row' } : {})} className={`flex min-w-0 flex-1 items-center rounded-md ${rowCurrent ? accent.tint : 'hover:bg-white/[0.05]'}`}>
          <ArrowButton workspaceId={workspaceId} workspaceName={workspaceName} expanded={expanded} onToggle={onToggle} />
          <button type="button" disabled={workspace.projects.length === 0} onClick={here ? onToggle : enter} aria-expanded={here ? expanded : undefined} data-testid={`sidebar-workspace-${workspaceId}`} className={`relative h-8 min-w-0 flex-1 cursor-pointer truncate rounded-md pl-2.5 text-left font-medium text-zinc-100 disabled:cursor-default disabled:text-zinc-500 ${FOCUS_RING}`}>
            {tone ? <span aria-hidden="true" className={`absolute left-0 top-[9px] h-3.5 w-[3px] rounded-full ${tone.line}`} /> : null}
            {workspaceName}
          </button>
        </div>
        <WorkspaceReminders workspaceId={workspaceId} workspaceName={workspaceName} reminders={workspace.reminders} testIdPrefix="sidebar-" quiet />
        <AddTabButton workspace={workspace} onAdd={onAdd} />
      </div>
      {expanded ? <WorkspaceTabs workspace={workspace} current={current} memory={memory} actions={actions} accent={accent} adding={adding} onCreate={onCreate} onSelect={onSelect} /> : null}
    </li>
  );
}
