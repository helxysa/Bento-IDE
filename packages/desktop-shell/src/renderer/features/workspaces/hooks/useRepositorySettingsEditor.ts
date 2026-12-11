import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_REPOSITORY_SETTINGS,
  type ProjectBranchesDto,
  type RepositorySettings,
  type RepositorySettingsMap
} from '@bento/core-domain';
import { type IpcResponse } from '../../../../shared/contracts/workspaces-ipc';
import { type MainBranchesTarget } from './useMainBranchesController';

/** Edição, na pasta mãe, de quais filhos podem criar worktree e de quais branches. */
export interface RepositorySettingsEditor {
  readonly settingsOf: (relativePath: string) => RepositorySettings;
  /** Filho com a lista de branches aberta. */
  readonly openPath: string | null;
  readonly branches: ProjectBranchesDto | null;
  readonly toggleEnabled: (relativePath: string) => void;
  readonly toggleOpen: (relativePath: string) => void;
  readonly toggleBranch: (name: string) => void;
  readonly save: () => Promise<IpcResponse<unknown>>;
}

function toggled(list: ReadonlyArray<string>, name: string): ReadonlyArray<string> {
  return list.includes(name) ? list.filter((item) => item !== name) : [...list, name];
}

/** Novo mapa com a configuração de um filho trocada (filho sem nada salvo parte do padrão). */
function changed(
  map: RepositorySettingsMap,
  relativePath: string,
  change: (current: RepositorySettings) => RepositorySettings
): RepositorySettingsMap {
  return { ...map, [relativePath]: change(map[relativePath] ?? DEFAULT_REPOSITORY_SETTINGS) };
}

export function useRepositorySettingsEditor(target: MainBranchesTarget | null): RepositorySettingsEditor {
  const [edits, setEdits] = useState<RepositorySettingsMap>({});
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [branches, setBranches] = useState<ProjectBranchesDto | null>(null);

  useEffect(() => {
    setEdits(target?.project.repositorySettings ?? {});
    setOpenPath(null);
  }, [target]);

  useEffect(() => {
    setBranches(null);
    if (!target || !openPath) {
      return undefined;
    }
    let cancelled = false;
    void window.bentoApi.workspaces
      .listProjectBranches(target.workspaceId, target.project.id, openPath)
      .then((response) => {
        if (cancelled || !response.ok) {
          return;
        }
        setBranches(response.data);
        // Salvas que sumiram do repositório saem ao salvar, como na pasta que é repositório.
        const existing = new Set(response.data.branches.map((branch) => branch.name));
        setEdits((prev) =>
          changed(prev, openPath, (current) => ({
            ...current,
            mainBranches: current.mainBranches.filter((name) => existing.has(name))
          }))
        );
      });
    return () => {
      cancelled = true;
    };
  }, [target, openPath]);

  const settingsOf = useCallback((relativePath: string) => edits[relativePath] ?? DEFAULT_REPOSITORY_SETTINGS, [edits]);

  const toggleEnabled = useCallback((relativePath: string) => {
    setEdits((prev) => changed(prev, relativePath, (current) => ({ ...current, enabled: !current.enabled })));
  }, []);

  const toggleOpen = useCallback((relativePath: string) => {
    setOpenPath((prev) => (prev === relativePath ? null : relativePath));
  }, []);

  const toggleBranch = useCallback(
    (name: string) => {
      if (openPath) {
        setEdits((prev) =>
          changed(prev, openPath, (current) => ({ ...current, mainBranches: toggled(current.mainBranches, name) }))
        );
      }
    },
    [openPath]
  );

  const save = useCallback(async (): Promise<IpcResponse<unknown>> => {
    if (!target) {
      return { ok: true, data: null };
    }
    return window.bentoApi.workspaces.setRepositorySettings(target.workspaceId, target.project.id, edits);
  }, [target, edits]);

  return { settingsOf, openPath, branches, toggleEnabled, toggleOpen, toggleBranch, save };
}
