import { type AgentProjectDto, type TabMemoryDto } from '@bento/core-domain';
import { FOCUS_RING } from '../../../shared/ui';
import { SidebarTabRow, type SidebarAccent, type SidebarTabActions } from './SidebarTabRow';

export interface SidebarProjectProps {
  readonly project: AgentProjectDto;
  /** Workspace com 2+ pastas: os grupos se separam e a dica diz a pasta. */
  readonly grouped: boolean;
  readonly currentProject: boolean;
  readonly currentTabId: string | null;
  readonly accent: SidebarAccent;
  readonly memory: ReadonlyMap<string, TabMemoryDto>;
  readonly onSelect: (tabId: string | null) => void;
  readonly actions: SidebarTabActions;
}

/** As abas de uma pasta. O nome da pasta fica no alto da tela; aqui só a pasta sem aba o mostra, para dar para entrar (R50). */
export function SidebarProject({ project, grouped, currentProject, currentTabId, accent, memory, onSelect, actions }: SidebarProjectProps) {
  const folder = grouped ? project.projectName : undefined;
  return (
    <li aria-label={folder ? `Pasta ${folder}` : undefined} className="border-t border-white/[0.08] first:border-t-0">
      {folder && project.agents.length === 0 ? (
        <button type="button" onClick={() => onSelect(null)} data-testid={`sidebar-project-${project.projectId}`} className={`flex h-8 w-full cursor-pointer items-center rounded-md pl-[42px] pr-2 text-left ${currentProject ? `${accent.tint} text-zinc-100` : 'text-zinc-500 hover:bg-white/[0.05]'} ${FOCUS_RING}`}>
          <span className="truncate">{folder}</span>
        </button>
      ) : null}
      {project.agents.map((agent) => (
        <SidebarTabRow actions={actions} key={agent.tabId} agent={agent} projectId={project.projectId} folder={folder} accent={accent} current={agent.tabId === currentTabId} memory={memory.get(agent.tabId)} onSelect={() => onSelect(agent.tabId)} />
      ))}
    </li>
  );
}
