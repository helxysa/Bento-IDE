import { err, ok, type Result, ValueObject } from '../../../shared';
import { InvalidWorkspaceNameError } from './WorkspaceErrors';

interface WorkspaceNameProps {
  readonly value: string;
}

const MAX_WORKSPACE_NAME_LENGTH = 50;

export class WorkspaceName extends ValueObject<WorkspaceNameProps> {
  private constructor(value: string) {
    super({ value });
  }

  public static create(raw: string): Result<WorkspaceName, InvalidWorkspaceNameError> {
    const normalized = raw.trim();
    if (normalized.length === 0) {
      return err(new InvalidWorkspaceNameError('Informe um nome para a Workspace.'));
    }

    if (normalized.length > MAX_WORKSPACE_NAME_LENGTH) {
      return err(
        new InvalidWorkspaceNameError(
          `O nome da Workspace deve ter no máximo ${MAX_WORKSPACE_NAME_LENGTH} caracteres.`
        )
      );
    }

    return ok(new WorkspaceName(normalized));
  }

  public get value(): string {
    return this.props.value;
  }

  public equalsIgnoreCase(other: WorkspaceName): boolean {
    return this.value.toLowerCase() === other.value.toLowerCase();
  }
}
