import { useState } from 'react';
import { type EnvironmentRepositoryChoice } from '@bento/core-domain';
import { PillButton } from '../../../shared/ui';
import { type EnvironmentRepositoryOption } from '../hooks/useEnvironmentRepositories';

export interface NewEnvironmentPanelProps {
  readonly repositories: ReadonlyArray<EnvironmentRepositoryOption>;
  readonly onCreate: (choices: ReadonlyArray<EnvironmentRepositoryChoice>) => void;
}

/** Origem padrão: a primeira branch permitida; sem nenhuma, a branch atual do repositório. */
function defaultOrigin(repository: EnvironmentRepositoryOption): string {
  return repository.mainBranches[0] ?? '';
}

function countLabel(count: number): string {
  return count === 1 ? 'Abrir com 1 repositório' : `Abrir com ${count} repositórios`;
}

interface RowProps {
  readonly repository: EnvironmentRepositoryOption;
  readonly checked: boolean;
  readonly origin: string;
  readonly onToggle: () => void;
  readonly onOrigin: (branch: string) => void;
}

function RepositoryChoiceRow({ repository, checked, origin, onToggle, onOrigin }: RowProps) {
  const path = repository.relativePath;
  return (
    <li className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-white/[0.05]">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          data-testid={`new-env-repo-${path}`}
          className="h-3.5 w-3.5 accent-zinc-300"
        />
        <span className="truncate text-zinc-100">{repository.name}</span>
        {path === repository.name ? null : <span className="truncate font-mono text-[10.5px] text-zinc-500">{path}</span>}
      </label>
      {repository.mainBranches.length > 0 ? (
        <select
          value={origin}
          onChange={(event) => onOrigin(event.target.value)}
          aria-label={`Branch de origem: ${repository.name}`}
          data-testid={`new-env-origin-${path}`}
          className="max-w-[160px] rounded-md border border-white/[0.08] bg-[#1b1d23] px-1.5 py-0.5 font-mono text-[11px] text-zinc-200 outline-none"
        >
          {repository.mainBranches.map((branch) => (
            <option key={branch} value={branch}>
              {branch}
            </option>
          ))}
        </select>
      ) : (
        <span className="max-w-[160px] truncate font-mono text-[11px] text-zinc-500" title="Branch atual">
          {repository.currentBranch ?? 'HEAD'}
        </span>
      )}
    </li>
  );
}

/** "+" da pasta mãe: marcar os repositórios do ambiente e a branch de origem de cada um. */
export function NewEnvironmentPanel({ repositories, onCreate }: NewEnvironmentPanelProps) {
  const [checked, setChecked] = useState<ReadonlyArray<string>>([]);
  const [origins, setOrigins] = useState<Readonly<Record<string, string>>>({});
  const originOf = (repository: EnvironmentRepositoryOption) => origins[repository.relativePath] ?? defaultOrigin(repository);
  const toggle = (path: string) =>
    setChecked((prev) => (prev.includes(path) ? prev.filter((item) => item !== path) : [...prev, path]));

  const create = () => {
    const choices = repositories
      .filter((repository) => checked.includes(repository.relativePath))
      .map((repository): EnvironmentRepositoryChoice => {
        const origin = originOf(repository);
        return origin ? { repositoryPath: repository.relativePath, baseBranch: origin } : { repositoryPath: repository.relativePath };
      });
    onCreate(choices);
  };

  return (
    <div data-testid="new-environment-panel" className="w-[340px]">
      <p className="px-2.5 pb-1 pt-1.5 text-[10px] text-zinc-500">Repositórios da aba (worktree só pelo Claude)</p>
      <ul className="max-h-72 overflow-y-auto">
        {repositories.map((repository) => (
          <RepositoryChoiceRow
            key={repository.relativePath}
            repository={repository}
            checked={checked.includes(repository.relativePath)}
            origin={originOf(repository)}
            onToggle={() => toggle(repository.relativePath)}
            onOrigin={(branch) => setOrigins((prev) => ({ ...prev, [repository.relativePath]: branch }))}
          />
        ))}
      </ul>
      <div className="flex justify-end px-1.5 pb-1 pt-2">
        <PillButton variant="primary" disabled={checked.length === 0} onClick={create} data-testid="new-env-create">
          {countLabel(checked.length)}
        </PillButton>
      </div>
    </div>
  );
}
