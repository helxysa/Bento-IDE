import { err, ok, type Result } from '../../../shared';
import { type RepositorySettingsMap } from '../domain/Project';
import { type ProjectNotFoundError, type WorkspaceNotFoundError } from '../domain/WorkspaceErrors';
import { type WorkspaceRepository } from '../domain/WorkspaceRepository';
import { toWorkspaceDto, type WorkspaceDto } from './WorkspaceDto';
import { findWorkspaceProject } from '../domain/findWorkspaceProject';

export interface SetProjectRepositorySettingsInput {
  readonly workspaceId: string;
  readonly projectId: string;
  /** Mapa completo: substitui o salvo (filho ausente volta ao padrão). */
  readonly settings: RepositorySettingsMap;
}

export type SetProjectRepositorySettingsError = WorkspaceNotFoundError | ProjectNotFoundError;

/** Pasta mãe: quais filhos podem criar worktree e de quais branches. */
export class SetProjectRepositorySettingsUseCase {
  public constructor(private readonly repository: WorkspaceRepository) {}

  public async execute(
    input: SetProjectRepositorySettingsInput
  ): Promise<Result<WorkspaceDto, SetProjectRepositorySettingsError>> {
    const found = await findWorkspaceProject(this.repository, input.workspaceId, input.projectId);
    if (!found.ok) {
      return err(found.error);
    }
    const { workspace } = found.value;
    workspace.updateProjectRepositorySettings(input.projectId, input.settings);
    await this.repository.save(workspace);
    return ok(toWorkspaceDto(workspace));
  }
}
