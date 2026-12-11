import { useCallback, useEffect, useState } from 'react';
import { type ProjectBranchesDto, type ProjectDto, type WorkspaceDto } from '@bento/core-domain';
import { type AutomaticShare } from '../../../../shared/contracts/task-tabs-ipc';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';

/** Projeto cujas branches principais e pastas compartilhadas estão sendo editadas. */
export interface MainBranchesTarget {
  readonly workspaceId: string;
  readonly project: ProjectDto;
}

export interface MainBranchesController {
  readonly data: ProjectBranchesDto | null;
  readonly checked: ReadonlyArray<string>;
  readonly error: string | null;
  readonly saving: boolean;
  /** Pastas que o usuário escolheu (salvas + recém-adicionadas), cada uma marcada ou não. */
  readonly sharedOptions: ReadonlyArray<string>;
  readonly sharedChecked: ReadonlyArray<string>;
  /** Já salvas e desmarcadas: saem de todas as worktrees ao salvar. */
  readonly pendingRemoval: ReadonlyArray<string>;
  readonly automaticShares: ReadonlyArray<AutomaticShare>;
  readonly addSharedPath: () => Promise<void>;
  readonly toggleShared: (relative: string) => void;
  readonly toggle: (name: string) => void;
  readonly save: () => Promise<void>;
}

export function useMainBranchesController(
  target: MainBranchesTarget | null,
  onSaved: (workspace: WorkspaceDto) => void,
  onClose: () => void,
  /** Salva antes das branches e pastas (configuração dos repositórios da pasta mãe). */
  beforeSave: () => Promise<IpcResponse<unknown>>
): MainBranchesController {
  const [data, setData] = useState<ProjectBranchesDto | null>(null);
  const [checked, setChecked] = useState<ReadonlyArray<string>>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sharedOptions, setSharedOptions] = useState<ReadonlyArray<string>>([]);
  const [sharedChecked, setSharedChecked] = useState<ReadonlyArray<string>>([]);
  const [automaticShares, setAutomaticShares] = useState<ReadonlyArray<AutomaticShare>>([]);

  useEffect(() => {
    if (!target) {
      return undefined;
    }
    let cancelled = false;
    setData(null);
    setError(null);
    setSharedOptions(target.project.sharedPaths);
    setSharedChecked(target.project.sharedPaths);
    void window.bentoApi.taskTabs.listAutomaticShares(target.project.path).then((response) => {
      if (!cancelled && response.ok) {
        setAutomaticShares(response.data);
      }
    });
    void window.bentoApi.workspaces
      .listProjectBranches(target.workspaceId, target.project.id)
      .then((response) => {
        if (cancelled) {
          return;
        }
        if (!response.ok) {
          setError(response.error.message);
          return;
        }
        // Sem branches, o modal decide: fecha (fluxo antigo) ou mostra os repositórios da pasta.
        setData(response.data);
        setChecked(response.data.selected);
      });
    return () => {
      cancelled = true;
    };
  }, [target]);

  const toggle = useCallback((name: string) => {
    setChecked((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  }, []);

  const addSharedPath = useCallback(async () => {
    if (!target) {
      return;
    }
    const response = await window.bentoApi.workspaces.pickSharedPath(target.project.path);
    if (!response.ok) {
      setError(response.error.message);
      return;
    }
    const picked = response.data;
    if (!picked) {
      return;
    }
    const isAutomatic = automaticShares.some(
      (item) => picked === item.path || picked.startsWith(`${item.path}/`)
    );
    if (!isAutomatic) {
      setError(null);
      setSharedOptions((prev) => (prev.includes(picked) ? prev : [...prev, picked]));
      setSharedChecked((prev) => (prev.includes(picked) ? prev : [...prev, picked]));
    } else {
      setError(`"${picked}" já é enviada automaticamente.`);
    }
  }, [target, automaticShares]);

  const toggleShared = useCallback((relative: string) => {
    setSharedChecked((prev) =>
      prev.includes(relative) ? prev.filter((item) => item !== relative) : [...prev, relative]
    );
  }, []);

  const pendingRemoval = (target?.project.sharedPaths ?? []).filter(
    (item) => !sharedChecked.includes(item)
  );

  const save = useCallback(async () => {
    if (!target) {
      return;
    }
    setSaving(true);
    const before = await beforeSave();
    const response = before.ok
      ? await window.bentoApi.workspaces.setMainBranches(
          target.workspaceId,
          target.project.id,
          checked
        )
      : before;
    const pathsResponse = response.ok
      ? await window.bentoApi.workspaces.setSharedPaths(
          target.workspaceId,
          target.project.id,
          sharedChecked
        )
      : response;
    if (pathsResponse.ok && pendingRemoval.length > 0) {
      await window.bentoApi.taskTabs.unlinkSharedPaths(
        target.project.id,
        target.project.path,
        pendingRemoval
      );
    }
    setSaving(false);
    if (!pathsResponse.ok) {
      setError(pathsResponse.error.message);
      return;
    }
    onSaved(pathsResponse.data);
    onClose();
  }, [target, checked, sharedChecked, pendingRemoval, onSaved, onClose, beforeSave]);

  return {
    data,
    checked,
    error,
    saving,
    sharedOptions,
    sharedChecked,
    pendingRemoval,
    automaticShares,
    addSharedPath,
    toggleShared,
    toggle,
    save
  };
}
