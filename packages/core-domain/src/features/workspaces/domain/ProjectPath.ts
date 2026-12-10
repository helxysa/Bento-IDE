import { err, ok, type Result, ValueObject } from '../../../shared';
import { InvalidProjectPathError } from './WorkspaceErrors';

interface ProjectPathProps {
  readonly value: string;
}

function normalizePosixPath(raw: string): string {
  const collapsed = raw.trim().replaceAll('\\', '/').replace(/\/+/g, '/');
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed;
}

export class ProjectPath extends ValueObject<ProjectPathProps> {
  private constructor(value: string) {
    super({ value });
  }

  public static create(raw: string): Result<ProjectPath, InvalidProjectPathError> {
    const normalized = normalizePosixPath(raw);
    if (!normalized.startsWith('/')) {
      return err(
        new InvalidProjectPathError('O caminho do projeto deve ser um caminho absoluto.')
      );
    }

    return ok(new ProjectPath(normalized));
  }

  public get value(): string {
    return this.props.value;
  }

  public get folderName(): string {
    if (this.value === '/') {
      return '/';
    }
    const segments = this.value.split('/');
    return segments[segments.length - 1] ?? this.value;
  }
}
