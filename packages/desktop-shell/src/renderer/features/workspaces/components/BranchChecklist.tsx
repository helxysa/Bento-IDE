import { useMemo, useState } from 'react';
import { type BranchInfo } from '@bento/core-domain';
import { scoreText } from '../../../../shared/search/fuzzyScore';

export interface BranchChecklistProps {
  readonly branches: ReadonlyArray<BranchInfo>;
  readonly checked: ReadonlyArray<string>;
  readonly onToggle: (name: string) => void;
}

/** Busca e lista de branches com caixa de seleção (branches principais de um repositório). */
export function BranchChecklist({ branches, checked, onToggle }: BranchChecklistProps) {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const term = query.trim();
    if (term.length === 0) {
      return branches;
    }
    return branches
      .map((branch) => ({ branch, score: scoreText(term, branch.name) }))
      .filter((item): item is { branch: BranchInfo; score: number } => item.score !== null)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.branch);
  }, [branches, query]);

  return (
    <>
      <div className="px-4 pb-1">
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar branch"
          aria-label="Buscar branch"
          data-testid="main-branches-search"
          autoFocus
          className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-white/[0.2]"
        />
      </div>

      <ul className="max-h-72 overflow-y-auto px-2 py-1" data-testid="main-branches-list">
        {visible.map((branch) => (
          <li key={branch.name}>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs hover:bg-white/[0.05]">
              <input
                type="checkbox"
                checked={checked.includes(branch.name)}
                onChange={() => onToggle(branch.name)}
                data-testid={`main-branch-option-${branch.name}`}
                className="h-3.5 w-3.5 accent-zinc-300"
              />
              <span className="truncate font-mono text-zinc-100">{branch.name}</span>
              {branch.isCurrent ? <span className="text-[10px] text-zinc-500">atual</span> : null}
              {branch.isRemoteOnly ? <span className="text-[10px] text-zinc-500">remota</span> : null}
            </label>
          </li>
        ))}
        {visible.length === 0 ? (
          <li className="px-3 py-2 text-xs text-zinc-500">Nenhuma branch encontrada.</li>
        ) : null}
      </ul>
    </>
  );
}
