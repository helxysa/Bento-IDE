import { err, ok, type Result, ValueObject } from '../../../shared';
import { InvalidTaskTabTitleError } from './TaskTabErrors';

interface TaskTabTitleProps {
  readonly value: string;
}

export const MAX_TAB_TITLE_LENGTH = 40;

export class TaskTabTitle extends ValueObject<TaskTabTitleProps> {
  private constructor(value: string) {
    super({ value });
  }

  public static create(raw: string): Result<TaskTabTitle, InvalidTaskTabTitleError> {
    const normalized = raw.trim();
    if (normalized.length === 0) {
      return err(new InvalidTaskTabTitleError('O título da aba não pode ser vazio.'));
    }

    if (normalized.length > MAX_TAB_TITLE_LENGTH) {
      return err(
        new InvalidTaskTabTitleError(
          `O título da aba deve ter no máximo ${MAX_TAB_TITLE_LENGTH} caracteres.`
        )
      );
    }

    return ok(new TaskTabTitle(normalized));
  }

  public get value(): string {
    return this.props.value;
  }
}
