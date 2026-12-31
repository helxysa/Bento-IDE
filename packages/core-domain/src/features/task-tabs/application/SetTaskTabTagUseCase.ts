import { err, ok, type Result } from '../../../shared';
import { InvalidTaskTabTitleError, TaskTabNotFoundError } from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { cleanTabTag, MAX_TAB_TAG_LENGTH } from '../domain/TaskTabTag';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { type TaskTabDto, toTaskTabDto } from './TaskTabDto';

export interface SetTaskTabTagInput {
  readonly tabId: string;
  /** null = sem tag. */
  readonly tag: string | null;
  /** Nome novo junto (tirar o `feat:` do título): tudo numa gravação só. */
  readonly title?: string | undefined;
}

export class SetTaskTabTagUseCase {
  public constructor(private readonly repository: TaskTabRepository) {}

  public async execute(input: SetTaskTabTagInput): Promise<Result<TaskTabDto, TaskTabNotFoundError | InvalidTaskTabTitleError>> {
    const tab = await this.repository.findById(input.tabId);
    if (!tab) {
      return err(new TaskTabNotFoundError(input.tabId));
    }
    if (input.title !== undefined) {
      const title = TaskTabTitle.create(input.title);
      if (!title.ok) {
        return err(title.error);
      }
      tab.rename(title.value);
    }
    const tag = input.tag === null ? null : cleanTabTag(input.tag);
    if (input.tag !== null && tag === null) {
      return err(new InvalidTaskTabTitleError(`A tag deve ter de 1 a ${MAX_TAB_TAG_LENGTH} caracteres.`));
    }
    tab.applyTag(tag);
    await this.repository.save(tab);
    return ok(toTaskTabDto(tab));
  }
}
