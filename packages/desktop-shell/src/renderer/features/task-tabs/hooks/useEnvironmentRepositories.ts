import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_REPOSITORY_SETTINGS, type DiscoveredRepository, type ProjectDto } from '@bento/core-domain';

/** De onde o "+" lê o que oferecer: a pasta vinculada e o workspace dela. */
export interface NewTabSource {
  readonly workspaceId: string;
  readonly project: ProjectDto;
}

/** Repositório filho que pode entrar no ambiente, com as branches de origem permitidas. */
export interface EnvironmentRepositoryOption extends DiscoveredRepository {
  /** Vazio = parte da branch atual. */
  readonly mainBranches: ReadonlyArray<string>;
}

/** Filhos da pasta mãe com "Pode criar worktree" ligado; pasta que já é repositório devolve vazio. */
export function useEnvironmentRepositories(source: NewTabSource): ReadonlyArray<EnvironmentRepositoryOption> {
  const { workspaceId, project } = source;
  const [found, setFound] = useState<ReadonlyArray<DiscoveredRepository>>([]);

  useEffect(() => {
    let cancelled = false;
    void window.bentoApi.workspaces.listProjectRepositories(workspaceId, project.id).then((response) => {
      if (!cancelled) {
        setFound(response.ok && !response.data.insideRepository ? response.data.repositories : []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, project.id]);

  return useMemo(
    () =>
      found
        .map((repository) => ({
          repository,
          settings: project.repositorySettings[repository.relativePath] ?? DEFAULT_REPOSITORY_SETTINGS
        }))
        .filter(({ settings }) => settings.enabled)
        .map(({ repository, settings }) => ({ ...repository, mainBranches: settings.mainBranches })),
    [found, project.repositorySettings]
  );
}
