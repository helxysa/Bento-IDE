import { Entity, err, ok, type Result } from '../../../shared';
import { type InvalidTaskTabTitleError } from './TaskTabErrors';
import { TaskTabTitle } from './TaskTabTitle';

export type TaskTabStatus = 'active' | 'background' | 'hibernated';

/** Worktree de um repositório filho dentro do ambiente da pasta mãe. */
export interface TaskTabCheckout {
  /** Caminho do repositório relativo à pasta vinculada (ex.: `backend`). */
  readonly repositoryPath: string;
  readonly directory: string;
  /** Branch interna da worktree (`bento/...`), apagada ao fechar a aba. */
  readonly branchName: string;
  /** Branch escolhida como origem. */
  readonly baseBranch: string | null;
}

export interface TaskTabSnapshot {
  readonly id: string;
  readonly workspaceId: string;
  readonly projectId: string;
  readonly title: string;
  readonly index: number;
  readonly status: TaskTabStatus;
  readonly workspaceDirectory: string;
  readonly branchName: string | null;
  /** Branch de onde a worktree foi criada; null na aba raiz e em abas antigas. */
  readonly baseBranch: string | null;
  readonly isRootTab: boolean;
  /** Aba aberta numa worktree que já existia: fechar a aba não apaga a worktree nem a branch. */
  readonly keepsWorktree?: boolean | undefined;
  readonly tmuxSessionName: string;
  readonly portOffset: number;
  readonly createdAt: string;
  /** Pasta mãe: uma worktree por repositório; vazio na aba de repositório único. */
  readonly checkouts: ReadonlyArray<TaskTabCheckout>;
}

export interface CreateTaskTabParams {
  readonly id: string;
  readonly workspaceId: string;
  readonly projectId: string;
  readonly title: TaskTabTitle;
  readonly index: number;
  readonly status?: TaskTabStatus;
  readonly workspaceDirectory: string;
  readonly branchName: string | null;
  readonly baseBranch?: string | null;
  readonly isRootTab: boolean;
  readonly tmuxSessionName: string;
  readonly portOffset: number;
  readonly createdAt?: string;
  readonly checkouts?: ReadonlyArray<TaskTabCheckout>;
  readonly keepsWorktree?: boolean;
}

export class TaskTab extends Entity<string> {
  private readonly _workspaceId: string;
  private readonly _projectId: string;
  private _title: TaskTabTitle;
  private readonly _index: number;
  private _status: TaskTabStatus;
  private readonly _workspaceDirectory: string;
  private readonly _branchName: string | null;
  private readonly _baseBranch: string | null;
  private readonly _isRootTab: boolean;
  private readonly _tmuxSessionName: string;
  private readonly _portOffset: number;
  private readonly _createdAt: string;
  private readonly _checkouts: ReadonlyArray<TaskTabCheckout>;
  private readonly _keepsWorktree: boolean;

  private constructor(params: CreateTaskTabParams) {
    super(params.id);
    this._workspaceId = params.workspaceId;
    this._projectId = params.projectId;
    this._title = params.title;
    this._index = params.index;
    this._status = params.status ?? 'active';
    this._workspaceDirectory = params.workspaceDirectory;
    this._branchName = params.branchName;
    this._baseBranch = params.baseBranch ?? null;
    this._isRootTab = params.isRootTab;
    this._tmuxSessionName = params.tmuxSessionName;
    this._portOffset = params.portOffset;
    this._createdAt = params.createdAt ?? new Date().toISOString();
    this._checkouts = params.checkouts ?? [];
    this._keepsWorktree = params.keepsWorktree === true;
  }

  public static create(params: CreateTaskTabParams): TaskTab {
    return new TaskTab(params);
  }

  public static rehydrate(
    snapshot: TaskTabSnapshot
  ): Result<TaskTab, InvalidTaskTabTitleError> {
    const titleResult = TaskTabTitle.create(snapshot.title);
    if (!titleResult.ok) {
      return err(titleResult.error);
    }

    return ok(
      new TaskTab({
        id: snapshot.id,
        workspaceId: snapshot.workspaceId,
        projectId: snapshot.projectId,
        title: titleResult.value,
        index: snapshot.index,
        status: snapshot.status,
        workspaceDirectory: snapshot.workspaceDirectory,
        branchName: snapshot.branchName,
        baseBranch: snapshot.baseBranch ?? null,
        isRootTab: snapshot.isRootTab,
        tmuxSessionName: snapshot.tmuxSessionName,
        portOffset: snapshot.portOffset,
        createdAt: snapshot.createdAt,
        checkouts: snapshot.checkouts ?? [],
        keepsWorktree: snapshot.keepsWorktree === true
      })
    );
  }

  public get workspaceId(): string {
    return this._workspaceId;
  }

  public get projectId(): string {
    return this._projectId;
  }

  public get title(): TaskTabTitle {
    return this._title;
  }

  public get index(): number {
    return this._index;
  }

  public get status(): TaskTabStatus {
    return this._status;
  }

  public get workspaceDirectory(): string {
    return this._workspaceDirectory;
  }

  public get branchName(): string | null {
    return this._branchName;
  }

  public get baseBranch(): string | null {
    return this._baseBranch;
  }

  public get isRootTab(): boolean {
    return this._isRootTab;
  }

  public get tmuxSessionName(): string {
    return this._tmuxSessionName;
  }

  public get portOffset(): number {
    return this._portOffset;
  }

  public get keepsWorktree(): boolean {
    return this._keepsWorktree;
  }

  public get checkouts(): ReadonlyArray<TaskTabCheckout> {
    return this._checkouts;
  }

  /** Pastas com trabalho da aba: as worktrees do ambiente ou a própria pasta da aba. */
  public get workDirectories(): ReadonlyArray<string> {
    return this._checkouts.length > 0
      ? this._checkouts.map((checkout) => checkout.directory)
      : [this._workspaceDirectory];
  }

  public rename(newTitle: TaskTabTitle): void {
    this._title = newTitle;
  }

  public markActive(): void {
    this._status = 'active';
  }

  public markBackground(): void {
    this._status = 'background';
  }

  public markHibernated(): void {
    this._status = 'hibernated';
  }

  public toSnapshot(): TaskTabSnapshot {
    return {
      id: this.id,
      workspaceId: this._workspaceId,
      projectId: this._projectId,
      title: this._title.value,
      index: this._index,
      status: this._status,
      workspaceDirectory: this._workspaceDirectory,
      branchName: this._branchName,
      baseBranch: this._baseBranch,
      isRootTab: this._isRootTab,
      tmuxSessionName: this._tmuxSessionName,
      portOffset: this._portOffset,
      createdAt: this._createdAt,
      checkouts: this._checkouts,
      ...(this._keepsWorktree ? { keepsWorktree: true } : {})
    };
  }
}
