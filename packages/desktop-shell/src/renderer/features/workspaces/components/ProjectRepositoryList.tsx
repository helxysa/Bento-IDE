import { GitBranch } from 'lucide-react';
import { type DiscoveredRepository } from '@bento/core-domain';

export interface ProjectRepositoryListProps {
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  readonly truncated: boolean;
}

/** Repositórios achados dentro da pasta vinculada, cada um com a branch atual. */
export function ProjectRepositoryList({ repositories, truncated }: ProjectRepositoryListProps) {
  return (
    <div className="px-2 py-1">
      <ul className="max-h-72 overflow-y-auto" data-testid="project-repository-list">
        {repositories.map((repository) => (
          <li
            key={repository.relativePath}
            data-testid={`project-repository-${repository.relativePath}`}
            className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[11px]"
          >
            <span className="shrink-0 font-medium text-zinc-100">{repository.name}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-zinc-500">
              {repository.relativePath === repository.name ? '' : repository.relativePath}
            </span>
            <span className="flex shrink-0 items-center gap-1 font-mono text-[10.5px] text-zinc-400">
              <GitBranch size={12} strokeWidth={1.6} className="text-zinc-500" />
              {repository.currentBranch ?? 'Sem branch'}
            </span>
          </li>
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
