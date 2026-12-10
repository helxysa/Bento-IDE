import { useState } from 'react';
import { Folder, FolderPlus, GitBranch } from 'lucide-react';
import { type ProjectDto } from '@bento/core-domain';
import { IconCloseButton } from '../../../shared/ui';
import { shortPath, VISIBLE_PROJECTS, visibleProjects } from '../model/workspaceCardModel';

export interface ProjectPillListProps {
  readonly workspaceName: string;
  readonly projects: ReadonlyArray<ProjectDto>;
  readonly selectedProjectId: string | null;
  readonly onSelectProject: (projectId: string) => void;
  readonly onRequestRemoveProject: (project: ProjectDto) => void;
  readonly onConfigureBranches: (project: ProjectDto) => void;
  readonly onAttachProject: () => void;
}

interface ProjectRowProps {
  readonly project: ProjectDto;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly onRemove: () => void;
  readonly onConfigureBranches: () => void;
}

/** Linha compacta: clicar (ou Enter) abre a IDE direto; branch e remover aparecem no hover/foco. */
function ProjectRow({ project, selected, onSelect, onRemove, onConfigureBranches }: ProjectRowProps) {
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        data-testid={`project-pill-${project.name}`}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect();
          }
        }}
        className={`group/project flex h-7 cursor-pointer items-center gap-2 rounded-md px-1.5 transition-colors focus:outline-none focus-visible:bg-white/[0.06] ${selected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'}`}
      >
        <Folder size={12} strokeWidth={1.6} className="shrink-0 text-zinc-500" />
        <span className="max-w-[45%] shrink-0 truncate text-[11px] font-medium text-zinc-100">{project.name}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-500" title={project.path}>
          {shortPath(project.path)}
        </span>
        <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover/project:opacity-100 group-focus-within/project:opacity-100">
          <button
            type="button"
            aria-label={`Branches principais de ${project.name}`}
            title={project.mainBranches.length > 0 ? `Branches principais: ${project.mainBranches.join(', ')}` : 'Escolher branches principais'}
            data-testid={`configure-branches-${project.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onConfigureBranches();
            }}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100"
          >
            <GitBranch size={12} strokeWidth={1.6} />
          </button>
          <IconCloseButton size="sm" label={`Remover projeto ${project.name}`} testId={`remove-project-${project.name}`} onClick={onRemove} />
        </span>
      </div>
    </li>
  );
}

/**
 * Projetos do cartão: os 3 primeiros e um "+N" que expande ali mesmo (abrir o workspace abriria o
 * primeiro projeto, não o que a pessoa procura). Sem projeto, o próprio aviso vincula uma pasta.
 */
export function ProjectPillList({ workspaceName, projects, selectedProjectId, onSelectProject, onRequestRemoveProject, onConfigureBranches, onAttachProject }: ProjectPillListProps) {
  const [expanded, setExpanded] = useState(false);
  if (projects.length === 0) {
    return (
      <button
        type="button"
        onClick={onAttachProject}
        data-testid={`attach-project-empty-${workspaceName}`}
        className="flex h-7 cursor-pointer items-center gap-2 rounded-md border border-dashed border-white/[0.08] px-2 text-[11px] text-zinc-500 hover:border-white/[0.14] hover:text-zinc-300"
      >
        <FolderPlus size={12} strokeWidth={1.6} />
        <span>Nenhuma pasta vinculada. Vincular pasta</span>
      </button>
    );
  }
  const { visible, hiddenCount } = visibleProjects(projects, expanded);
  const canCollapse = expanded && projects.length > VISIBLE_PROJECTS;
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col" data-testid="project-pill-list">
        {visible.map((project) => (
          <ProjectRow
            key={project.id}
            project={project}
            selected={project.id === selectedProjectId}
            onSelect={() => onSelectProject(project.id)}
            onRemove={() => onRequestRemoveProject(project)}
            onConfigureBranches={() => onConfigureBranches(project)}
          />
        ))}
      </ul>
      {hiddenCount > 0 || canCollapse ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          data-testid={`projects-more-${workspaceName}`}
          className="mt-0.5 self-start cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300"
        >
          {hiddenCount > 0 ? `+${hiddenCount}` : 'Mostrar menos'}
        </button>
      ) : null}
    </div>
  );
}
