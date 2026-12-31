import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_REPOSITORY_SETTINGS, type DiscoveredRepository, type ProjectDto } from '@bento/core-domain';

/** De onde o "+" lê o que oferecer: a pasta vinculada e o workspace dela. */
export interface NewTabSource {
  readonly workspaceId: string;
  readonly project: ProjectDto;
  /** As abas do projeto já carregaram: o pedido de aba da lateral pode ser atendido. */
  readonly ready?: boolean;
}

/** Repositório filho que pode entrar no ambiente, com as branches de origem permitidas. */
export interface EnvironmentRepositoryOption extends DiscoveredRepository {
  /** Vazio = parte da branch atual. */
  readonly mainBranches: ReadonlyArray<string>;
}

/** Filhos da pasta mãe com "Pode criar worktree" ligado; repositório devolve vazio; null = ainda lendo este projeto. */
export function useEnvironmentRepositories(source: NewTabSource): ReadonlyArray<EnvironmentRepositoryOption> | null {
  const { workspaceId, project } = source;
  const key = `${workspaceId}/${project.id}`;
  const [found, setFound] = useState<{ readonly key: string; readonly list: ReadonlyArray<DiscoveredRepository> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void window.bentoApi.workspaces.listProjectRepositories(workspaceId, project.id).then((response) => {
      if (!cancelled) {
        setFound({ key, list: response.ok && !response.data.insideRepository ? response.data.repositories : [] });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [key, workspaceId, project.id]);

  return useMemo(
    () =>
      found?.key !== key ? null : found.list
        .map((repository) => ({
          repository,
          settings: project.repositorySettings[repository.relativePath] ?? DEFAULT_REPOSITORY_SETTINGS
        }))
        .filter(({ settings }) => settings.enabled)
        .map(({ repository, settings }) => ({ ...repository, mainBranches: settings.mainBranches })),
    [found, key, project.repositorySettings]
  );
}
