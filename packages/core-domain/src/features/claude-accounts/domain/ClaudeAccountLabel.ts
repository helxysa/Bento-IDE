import { err, ok, type Result, ValueObject } from '../../../shared';
import { InvalidClaudeAccountLabelError } from './ClaudeAccountErrors';

interface ClaudeAccountLabelProps {
  readonly value: string;
}

const MAX_LABEL_LENGTH = 40;

export class ClaudeAccountLabel extends ValueObject<ClaudeAccountLabelProps> {
  private constructor(value: string) {
    super({ value });
  }

  public static create(
    raw: string
  ): Result<ClaudeAccountLabel, InvalidClaudeAccountLabelError> {
    const normalized = raw.trim();
    if (normalized.length === 0) {
      return err(new InvalidClaudeAccountLabelError('Informe um nome para a conta Claude.'));
    }

    if (normalized.length > MAX_LABEL_LENGTH) {
      return err(
        new InvalidClaudeAccountLabelError(
          `O nome da conta deve ter no máximo ${MAX_LABEL_LENGTH} caracteres.`
        )
      );
    }

    return ok(new ClaudeAccountLabel(normalized));
  }

  public get value(): string {
    return this.props.value;
  }

  public equalsIgnoreCase(other: ClaudeAccountLabel): boolean {
    return this.value.toLowerCase() === other.value.toLowerCase();
  }
}
