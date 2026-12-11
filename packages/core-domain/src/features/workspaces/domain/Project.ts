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
  /** Pasta mãe: configuração de cada repositório filho, pelo caminho relativo. */
  readonly repositorySettings: RepositorySettingsMap;
}

/** Repositório filho: se pode virar worktree e de quais branches ela pode sair. */
export interface RepositorySettings {
  readonly enabled: boolean;
  readonly mainBranches: ReadonlyArray<string>;
}

export type RepositorySettingsMap = Readonly<Record<string, RepositorySettings>>;

/** Filho sem configuração salva: pode criar worktree e parte da branch atual. */
export const DEFAULT_REPOSITORY_SETTINGS: RepositorySettings = { enabled: true, mainBranches: [] };

export interface CreateProjectParams {
  readonly id: string;
  readonly path: ProjectPath;
  readonly name?: string;
  readonly createdAt?: string;
  readonly mainBranches?: ReadonlyArray<string>;
  readonly sharedPaths?: ReadonlyArray<string>;
  readonly repositorySettings?: RepositorySettingsMap;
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

/** Chaves com a mesma regra de caminho das pastas enviadas; descarta configuração igual ao padrão. */
export function normalizeRepositorySettings(map: RepositorySettingsMap): RepositorySettingsMap {
  const result: Record<string, RepositorySettings> = {};
  for (const [rawPath, settings] of Object.entries(map)) {
    const [relativePath] = normalizeSharedPaths([rawPath]);
    const mainBranches = normalizeBranchNames(settings.mainBranches);
    if (relativePath && (!settings.enabled || mainBranches.length > 0)) {
      result[relativePath] = { enabled: settings.enabled, mainBranches };
    }
  }
  return result;
}

interface ProjectProps {
  readonly id: string;
  readonly name: string;
  readonly path: ProjectPath;
  readonly createdAt: string;
  readonly mainBranches: ReadonlyArray<string>;
  readonly sharedPaths: ReadonlyArray<string>;
  readonly repositorySettings: RepositorySettingsMap;
}

export class Project extends Entity<string> {
  private readonly props: ProjectProps;

  private constructor(props: ProjectProps) {
    super(props.id);
    this.props = props;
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
      sharedPaths: normalizeSharedPaths(params.sharedPaths ?? []),
      repositorySettings: normalizeRepositorySettings(params.repositorySettings ?? {})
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
        sharedPaths: snapshot.sharedPaths ?? [],
        repositorySettings: snapshot.repositorySettings ?? {}
      })
    );
  }

  public get name(): string {
    return this.props.name;
  }

  public get path(): ProjectPath {
    return this.props.path;
  }

  public get createdAt(): string {
    return this.props.createdAt;
  }

  public get mainBranches(): ReadonlyArray<string> {
    return this.props.mainBranches;
  }

  public get sharedPaths(): ReadonlyArray<string> {
    return this.props.sharedPaths;
  }

  public get repositorySettings(): RepositorySettingsMap {
    return this.props.repositorySettings;
  }

  /** Configuração de um filho; sem nada salvo, o padrão (ligado, parte da branch atual). */
  public settingsOf(relativePath: string): RepositorySettings {
    return this.props.repositorySettings[relativePath] ?? DEFAULT_REPOSITORY_SETTINGS;
  }

  public withMainBranches(names: ReadonlyArray<string>): Project {
    return new Project({ ...this.props, mainBranches: normalizeBranchNames(names) });
  }

  public withSharedPaths(paths: ReadonlyArray<string>): Project {
    return new Project({ ...this.props, sharedPaths: normalizeSharedPaths(paths) });
  }

  public withRepositorySettings(map: RepositorySettingsMap): Project {
    return new Project({ ...this.props, repositorySettings: normalizeRepositorySettings(map) });
  }

  public toSnapshot(): ProjectSnapshot {
    return {
      id: this.id,
      name: this.props.name,
      path: this.props.path.value,
      createdAt: this.props.createdAt,
      mainBranches: this.props.mainBranches,
      sharedPaths: this.props.sharedPaths,
      repositorySettings: this.props.repositorySettings
    };
  }
}
