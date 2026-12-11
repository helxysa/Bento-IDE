import { useEffect, useState } from 'react';
import { type DiscoveredRepository } from '@bento/core-domain';
import { type MainBranchesTarget } from './useMainBranchesController';

export interface ProjectRepositoriesState {
  /** Pronto para mostrar: carregou e há algo a escolher (branches ou repositórios). */
  readonly ready: boolean;
  /** Só na pasta mãe; pasta que já é repositório fica vazia (modo de sempre). */
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  readonly truncated: boolean;
}

interface LoadedRepositories {
  readonly loaded: boolean;
  readonly repositories: ReadonlyArray<DiscoveredRepository>;
  readonly truncated: boolean;
}

const LOADING: LoadedRepositories = { loaded: false, repositories: [], truncated: false };

/**
 * Repositórios da pasta vinculada para o modal de branches. Sem branches e sem repositórios
 * (pasta sem Git), fecha o modal como sempre fez.
 */
export function useProjectRepositories(
  target: MainBranchesTarget | null,
  branchesEmpty: boolean | null,
  onClose: () => void
): ProjectRepositoriesState {
  const [state, setState] = useState<LoadedRepositories>(LOADING);
  const nothingToChoose = branchesEmpty === true && state.loaded && state.repositories.length === 0;

  useEffect(() => {
    if (!target) {
      return undefined;
    }
    let cancelled = false;
    setState(LOADING);
    void window.bentoApi.workspaces
      .listProjectRepositories(target.workspaceId, target.project.id)
      .then((response) => {
        if (cancelled) {
          return;
        }
        const isParentFolder = response.ok && !response.data.insideRepository;
        setState({
          loaded: true,
          repositories: isParentFolder ? response.data.repositories : [],
          truncated: isParentFolder && response.data.truncated
        });
      });
    return () => {
      cancelled = true;
    };
  }, [target]);

  useEffect(() => {
    if (nothingToChoose) {
      onClose();
    }
  }, [nothingToChoose, onClose]);

  return {
    ready: state.loaded && !nothingToChoose,
    repositories: state.repositories,
    truncated: state.truncated
  };
}
