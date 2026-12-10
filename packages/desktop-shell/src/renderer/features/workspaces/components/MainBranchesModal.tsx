import { useMemo, useState } from 'react';
import { type WorkspaceDto } from '@bento/core-domain';
import { scoreText } from '../../../../shared/search/fuzzyScore';
import { PillButton } from '../../../shared/ui';
import { SharedPathsSection } from './SharedPathsSection';
import { type MainBranchesTarget, useMainBranchesController } from '../hooks/useMainBranchesController';

export type { MainBranchesTarget };

export interface MainBranchesModalProps {
  readonly target: MainBranchesTarget | null;
  readonly onSaved: (workspace: WorkspaceDto) => void;
  readonly onClose: () => void;
}

export function MainBranchesModal({ target, onSaved, onClose }: MainBranchesModalProps) {
  const {
    data,
    checked,
    error,
    saving,
    toggle,
    save,
    sharedOptions,
    sharedChecked,
    pendingRemoval,
    automaticShares,
    addSharedPath,
    toggleShared
  } = useMainBranchesController(
    target,
    onSaved,
    onClose
  );

  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const all = data?.branches ?? [];
    const term = query.trim();
    if (term.length === 0) {
      return all;
    }
    return all
      .map((branch) => ({ branch, score: scoreText(term, branch.name) }))
      .filter((item): item is { branch: (typeof all)[number]; score: number } => item.score !== null)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.branch);
  }, [data, query]);

  if (!target || (!data && !error)) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Branches principais"
      data-testid="main-branches-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#1e2026] shadow-2xl"
      >
        <div className="px-5 pb-2 pt-4">
          <h2 className="text-sm font-semibold text-zinc-100">Branches principais</h2>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {target.project.name}: novas abas partem de uma destas branches.
          </p>
        </div>

        {error ? <p className="px-5 py-2 text-xs text-rose-300">{error}</p> : null}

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
                  onChange={() => toggle(branch.name)}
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

        {data && data.missing.length > 0 ? (
          <p className="px-5 pb-1 text-[11px] text-zinc-500">
            Removidas do repositório e descartadas ao salvar: {data.missing.join(', ')}
          </p>
        ) : null}

        <SharedPathsSection
          automaticShares={automaticShares}
          options={sharedOptions}
          checked={sharedChecked}
          pendingRemoval={pendingRemoval}
          onToggle={toggleShared}
          onAdd={() => void addSharedPath()}
        />

        <div className="flex justify-end gap-2 px-5 pb-4 pt-3">
          <PillButton variant="secondary" onClick={onClose} data-testid="main-branches-skip">
            Pular
          </PillButton>
          <PillButton
            variant="primary"
            onClick={() => void save()}
            disabled={saving}
            data-testid="main-branches-save"
          >
            Salvar
          </PillButton>
        </div>
      </div>
    </div>
  );
}
