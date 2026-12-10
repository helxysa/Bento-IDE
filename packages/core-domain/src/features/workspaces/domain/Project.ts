import { Entity, err, ok, type Result } from '../../../shared';
import { ProjectPath } from './ProjectPath';
import { type InvalidProjectPathError } from './WorkspaceErrors';

export interface ProjectSnapshot {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly createdAt: string;
  /** Branches que o usuário escolheu como principais (origem das novas worktrees). */
  readonly mainBranches: ReadonlyArray<string>;
  /** Pastas/arquivos da raiz (caminhos relativos) enviados por symlink a toda nova worktree. */
  readonly sharedPaths: ReadonlyArray<string>;
}

export interface CreateProjectParams {
  readonly id: string;
  readonly path: ProjectPath;
  readonly name?: string;
  readonly createdAt?: string;
  readonly mainBranches?: ReadonlyArray<string>;
  readonly sharedPaths?: ReadonlyArray<string>;
}

/** Caminho relativo, sem `..`, sem absoluto, fora de `.git`; barras normalizadas e sem duplicados. */
export function normalizeSharedPaths(paths: ReadonlyArray<string>): ReadonlyArray<string> {
  const seen = new Set<string>();
  for (const raw of paths) {
    const cleaned = raw.trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/\/+$/, '');
    const segments = cleaned.split('/');
    const isAbsolute = cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned);
    const isUnsafe = segments.some((part) => part === '..' || part === '' || part === '.');
    if (cleaned.length > 0 && !isAbsolute && !isUnsafe && segments[0] !== '.git') {
      seen.add(cleaned);
    }
  }
  return [...seen];
}

export function normalizeBranchNames(names: ReadonlyArray<string>): ReadonlyArray<string> {
  const seen = new Set<string>();
  for (const raw of names) {
    const name = raw.trim();
    if (name.length > 0) {
      seen.add(name);
    }
  }
  return [...seen];
}

export class Project extends Entity<string> {
  private readonly _name: string;
  private readonly _path: ProjectPath;
  private readonly _createdAt: string;
  private readonly _mainBranches: ReadonlyArray<string>;
  private readonly _sharedPaths: ReadonlyArray<string>;

  private constructor(props: {
    readonly id: string;
    readonly name: string;
    readonly path: ProjectPath;
    readonly createdAt: string;
    readonly mainBranches: ReadonlyArray<string>;
    readonly sharedPaths: ReadonlyArray<string>;
  }) {
    super(props.id);
    this._name = props.name;
    this._path = props.path;
    this._createdAt = props.createdAt;
    this._mainBranches = props.mainBranches;
    this._sharedPaths = props.sharedPaths;
  }

  public static create(params: CreateProjectParams): Project {
    const trimmedName = params.name?.trim();
    const resolvedName =
      trimmedName && trimmedName.length > 0 ? trimmedName : params.path.folderName;
    const createdAt = params.createdAt ?? new Date().toISOString();
    return new Project({
      id: params.id,
      name: resolvedName,
      path: params.path,
      createdAt,
      mainBranches: normalizeBranchNames(params.mainBranches ?? []),
      sharedPaths: normalizeSharedPaths(params.sharedPaths ?? [])
    });
  }

  public static rehydrate(
    snapshot: ProjectSnapshot
  ): Result<Project, InvalidProjectPathError> {
    const pathResult = ProjectPath.create(snapshot.path);
    if (!pathResult.ok) {
      return err(pathResult.error);
    }

    return ok(
      Project.create({
        id: snapshot.id,
        name: snapshot.name,
        path: pathResult.value,
        createdAt: snapshot.createdAt,
        mainBranches: snapshot.mainBranches ?? [],
        sharedPaths: snapshot.sharedPaths ?? []
      })
    );
  }

  public get name(): string {
    return this._name;
  }

  public get path(): ProjectPath {
    return this._path;
  }

  public get createdAt(): string {
    return this._createdAt;
  }

  public get mainBranches(): ReadonlyArray<string> {
    return this._mainBranches;
  }

  public withMainBranches(names: ReadonlyArray<string>): Project {
    return new Project({
      id: this.id,
      name: this._name,
      path: this._path,
      createdAt: this._createdAt,
      mainBranches: normalizeBranchNames(names),
      sharedPaths: this._sharedPaths
    });
  }

  public get sharedPaths(): ReadonlyArray<string> {
    return this._sharedPaths;
  }

  public withSharedPaths(paths: ReadonlyArray<string>): Project {
    return new Project({
      id: this.id,
      name: this._name,
      path: this._path,
      createdAt: this._createdAt,
      mainBranches: this._mainBranches,
      sharedPaths: normalizeSharedPaths(paths)
    });
  }

  public toSnapshot(): ProjectSnapshot {
    return {
      id: this.id,
      name: this._name,
      path: this._path.value,
      createdAt: this._createdAt,
      mainBranches: this._mainBranches,
      sharedPaths: this._sharedPaths
    };
  }
}
