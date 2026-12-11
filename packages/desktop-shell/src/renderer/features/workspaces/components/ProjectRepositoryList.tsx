import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react';
import { type DiscoveredRepository, type RepositorySettings } from '@bento/core-domain';
import { SwitchToggle } from '../../../shared/ui';
import { BranchChecklist } from './BranchChecklist';
import { type RepositorySettingsEditor } from '../hooks/useRepositorySettingsEditor';

export interface ProjectRepositoryListProps {
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  readonly truncated: boolean;
  readonly editor: Pick<
    RepositorySettingsEditor,
    'settingsOf' | 'openPath' | 'branches' | 'toggleEnabled' | 'toggleOpen' | 'toggleBranch'
  >;
}

/** Sem branch marcada, a worktree sai da branch atual do repositório. */
function originLabel(settings: RepositorySettings): string {
  const count = settings.mainBranches.length;
  if (count === 0) {
    return 'Branch atual';
  }
  return `${count} ${count === 1 ? 'branch' : 'branches'}`;
}

interface RowProps {
  readonly repository: DiscoveredRepository;
  readonly editor: ProjectRepositoryListProps['editor'];
}

function RepositoryRow({ repository, editor }: RowProps) {
  const path = repository.relativePath;
  const settings = editor.settingsOf(path);
  const isOpen = editor.openPath === path && settings.enabled;
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <li data-testid={`project-repository-${path}`}>
      <div className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[11px]">
        <SwitchToggle
          label={`Pode criar worktree: ${repository.name}`}
          checked={settings.enabled}
          disabled={false}
          onChange={() => editor.toggleEnabled(path)}
        />
        <span className={`shrink-0 font-medium ${settings.enabled ? 'text-zinc-100' : 'text-zinc-500'}`}>
          {repository.name}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-500">
          {path === repository.name ? '' : path}
        </span>
        <span className="flex shrink-0 items-center gap-1 font-mono text-[10.5px] text-zinc-400">
          <GitBranch size={12} strokeWidth={1.6} className="text-zinc-500" />
          {repository.currentBranch ?? 'Sem branch'}
        </span>
        <button
          type="button"
          disabled={!settings.enabled}
          onClick={() => editor.toggleOpen(path)}
          data-testid={`project-repository-branches-${path}`}
          className="flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 disabled:opacity-40 disabled:hover:bg-transparent"
        >
          {originLabel(settings)}
          <Chevron size={12} strokeWidth={1.6} />
        </button>
      </div>
      {isOpen && editor.branches ? (
        <div className="pb-1 pl-6">
          <BranchChecklist
            branches={editor.branches.branches}
            checked={settings.mainBranches}
            onToggle={editor.toggleBranch}
          />
        </div>
      ) : null}
    </li>
  );
}

/** Repositórios da pasta mãe: chave "Pode criar worktree" e branches de origem de cada um. */
export function ProjectRepositoryList({ repositories, truncated, editor }: ProjectRepositoryListProps) {
  return (
    <div className="px-2 py-1">
      <ul className="max-h-96 overflow-y-auto" data-testid="project-repository-list">
        {repositories.map((repository) => (
          <RepositoryRow key={repository.relativePath} repository={repository} editor={editor} />
        ))}
      </ul>
      {truncated ? (
        <p className="px-3 pt-1 text-[11px] text-zinc-500">
          A busca parou no limite de pastas: pode haver repositório não listado.
        </p>
      ) : null}
    </div>
  );
}
