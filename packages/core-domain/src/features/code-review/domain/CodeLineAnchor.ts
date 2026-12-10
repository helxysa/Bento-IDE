import { DomainError, err, ok, type Result, ValueObject } from '../../../shared';

export class InvalidCodeLineAnchorError extends DomainError {
  public constructor(message: string) {
    super('INVALID_CODE_LINE_ANCHOR', message);
  }
}

export interface CodeLineAnchorProps {
  readonly filePath: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly selectedSnippet: string;
}

export type CodeLineAnchorSnapshot = CodeLineAnchorProps;

export class CodeLineAnchor extends ValueObject<CodeLineAnchorProps> {
  private constructor(props: CodeLineAnchorProps) {
    super(props);
  }

  public static create(
    params: CodeLineAnchorProps
  ): Result<CodeLineAnchor, InvalidCodeLineAnchorError> {
    const filePath = params.filePath.trim();
    if (filePath.length === 0) {
      return err(new InvalidCodeLineAnchorError('Informe o arquivo da discussão.'));
    }

    const startLine = Math.trunc(params.startLine);
    const endLine = Math.trunc(params.endLine);
    if (startLine < 1 || endLine < startLine) {
      return err(
        new InvalidCodeLineAnchorError(
          'O intervalo de linhas deve ter startLine >= 1 e endLine >= startLine.'
        )
      );
    }

    return ok(
      new CodeLineAnchor({
        filePath,
        startLine,
        endLine,
        selectedSnippet: params.selectedSnippet
      })
    );
  }

  public get filePath(): string {
    return this.props.filePath;
  }

  public get startLine(): number {
    return this.props.startLine;
  }

  public get endLine(): number {
    return this.props.endLine;
  }

  public get selectedSnippet(): string {
    return this.props.selectedSnippet;
  }

  public formatRangeLabel(): string {
    return this.startLine === this.endLine
      ? `${this.filePath}:${this.startLine}`
      : `${this.filePath}:${this.startLine}-${this.endLine}`;
  }

  public toSnapshot(): CodeLineAnchorSnapshot {
    return { ...this.props };
  }
}
