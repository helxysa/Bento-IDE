import { ValueObject } from '../../../shared';

export type FileChangeType = 'created' | 'modified' | 'deleted';
export type FileReviewStatus = 'pending' | 'accepted' | 'rejected';
/** Por que o arquivo entra na lista sem diff de texto. */
export type UnreviewableReason = 'binary' | 'too-large';

/** Registro do Claude: primeira vez que o arquivo foi tocado na sessão e quantas vezes. */
export interface FileTouch {
  readonly firstTouchedAtMs: number;
  readonly count: number;
}

export interface FileDiffStatProps {
  readonly relativePath: string;
  readonly additions: number;
  readonly deletions: number;
  readonly changeType: FileChangeType;
  readonly status: FileReviewStatus;
  /** Quando o arquivo foi alterado pela última vez (ms desde a época); 0 se desconhecido. */
  readonly modifiedAtMs: number;
  /** null = arquivo de texto com diff; senão o motivo de não haver diff. */
  readonly unreviewable: UnreviewableReason | null;
  /** Primeira vez que o Claude tocou o arquivo; null = origem desconhecida (fora do Claude). */
  readonly firstTouchedAtMs: number | null;
  /** Quantas vezes o Claude tocou o arquivo (0 = desconhecido). */
  readonly touchCount: number;
}

export type FileDiffStatSnapshot = FileDiffStatProps;

export class FileDiffStat extends ValueObject<FileDiffStatProps> {
  private constructor(props: FileDiffStatProps) {
    super(props);
  }

  public static create(params: {
    readonly relativePath: string;
    readonly additions: number;
    readonly deletions: number;
    readonly changeType: FileChangeType;
    readonly status?: FileReviewStatus;
    readonly modifiedAtMs?: number;
    readonly unreviewable?: UnreviewableReason | null;
  }): FileDiffStat {
    return new FileDiffStat({
      relativePath: params.relativePath.trim(),
      additions: Math.max(0, Math.trunc(params.additions)),
      deletions: Math.max(0, Math.trunc(params.deletions)),
      changeType: params.changeType,
      status: params.status ?? 'pending',
      modifiedAtMs: Math.max(0, Math.trunc(params.modifiedAtMs ?? 0)),
      unreviewable: params.unreviewable ?? null,
      firstTouchedAtMs: null,
      touchCount: 0
    });
  }

  public get relativePath(): string {
    return this.props.relativePath;
  }

  public get additions(): number {
    return this.props.additions;
  }

  public get deletions(): number {
    return this.props.deletions;
  }

  public get changeType(): FileChangeType {
    return this.props.changeType;
  }

  public get status(): FileReviewStatus {
    return this.props.status;
  }

  public get modifiedAtMs(): number {
    return this.props.modifiedAtMs;
  }

  public get firstTouchedAtMs(): number | null {
    return this.props.firstTouchedAtMs;
  }

  public withTouch(touch: FileTouch | undefined): FileDiffStat {
    return touch
      ? new FileDiffStat({ ...this.props, firstTouchedAtMs: touch.firstTouchedAtMs, touchCount: touch.count })
      : this;
  }

  public withStatus(status: FileReviewStatus): FileDiffStat {
    return new FileDiffStat({ ...this.props, status });
  }

  public toSnapshot(): FileDiffStatSnapshot {
    return { ...this.props };
  }
}
