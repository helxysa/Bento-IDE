import { type ProjectBranchesDto, type WorkspaceDto } from '@bento/core-domain';
import { PillButton } from '../../../shared/ui';
import { BranchChecklist } from './BranchChecklist';
import { ProjectRepositoryList } from './ProjectRepositoryList';
import { SharedPathsSection } from './SharedPathsSection';
import { type MainBranchesTarget, useMainBranchesController } from '../hooks/useMainBranchesController';
import { type ProjectRepositoriesState, useProjectRepositories } from '../hooks/useProjectRepositories';
import { type RepositorySettingsEditor, useRepositorySettingsEditor } from '../hooks/useRepositorySettingsEditor';

export type { MainBranchesTarget };

export interface MainBranchesModalProps {
  readonly target: MainBranchesTarget | null;
  readonly onSaved: (workspace: WorkspaceDto) => void;
  readonly onClose: () => void;
}

function subtitle(projectName: string, repoCount: number): string {
  if (repoCount === 0) {
    return `${projectName}: novas abas partem de uma destas branches.`;
  }
  const count = `${repoCount} ${repoCount === 1 ? 'repositório' : 'repositórios'}`;
  return `${projectName}: ${count}. Ligue os que podem criar worktree e escolha as branches de origem.`;
}

interface ModalChoicesProps {
  readonly data: ProjectBranchesDto | null;
  readonly repos: ProjectRepositoriesState;
  readonly editor: RepositorySettingsEditor;
  readonly checked: ReadonlyArray<string>;
  readonly onToggle: (name: string) => void;
}

/** Pasta mãe: lista os repositórios. Pasta que é repositório: branches como sempre. */
function ModalChoices({ data, repos, editor, checked, onToggle }: ModalChoicesProps) {
  if (repos.repositories.length > 0) {
    return (
      <ProjectRepositoryList repositories={repos.repositories} truncated={repos.truncated} editor={editor} />
    );
  }
  const missing = data?.missing ?? [];
  return (
    <>
      <BranchChecklist branches={data?.branches ?? []} checked={checked} onToggle={onToggle} />
      {missing.length > 0 ? (
        <p className="px-5 pb-1 text-[11px] text-zinc-500">
          Removidas do repositório e descartadas ao salvar: {missing.join(', ')}
        </p>
      ) : null}
    </>
  );
}

export function MainBranchesModal({ target, onSaved, onClose }: MainBranchesModalProps) {
  const editor = useRepositorySettingsEditor(target);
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
  } = useMainBranchesController(target, onSaved, onClose, editor.save);
  const repos = useProjectRepositories(target, data ? data.branches.length === 0 : null, onClose);

  if (!target || (!data && !error) || !repos.ready) {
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
        className={`w-full ${repos.repositories.length > 0 ? 'max-w-xl' : 'max-w-md'} rounded-2xl border border-white/[0.1] bg-[#1e2026] shadow-2xl`}
      >
        <div className="px-5 pb-2 pt-4">
          <h2 className="text-sm font-semibold text-zinc-100">Branches principais</h2>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            {subtitle(target.project.name, repos.repositories.length)}
          </p>
        </div>

        {error ? <p className="px-5 py-2 text-xs text-rose-300">{error}</p> : null}

        <ModalChoices data={data} repos={repos} editor={editor} checked={checked} onToggle={toggle} />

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
