import { err, ok, type Result } from '../../../shared';
import {
  type InvalidTaskTabTitleError,
  TaskTabNotFoundError
} from '../domain/TaskTabErrors';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { TaskTabTitle } from '../domain/TaskTabTitle';
import { type TaskTabDto, toTaskTabDto } from './TaskTabDto';

export interface RenameTaskTabInput {
  readonly tabId: string;
  readonly title: string;
}

export type RenameTaskTabError = TaskTabNotFoundError | InvalidTaskTabTitleError;

export class RenameTaskTabUseCase {
  public constructor(private readonly repository: TaskTabRepository) {}

  public async execute(
    input: RenameTaskTabInput
  ): Promise<Result<TaskTabDto, RenameTaskTabError>> {
    const tab = await this.repository.findById(input.tabId);
    if (!tab) {
      return err(new TaskTabNotFoundError(input.tabId));
    }

    const titleResult = TaskTabTitle.create(input.title);
    if (!titleResult.ok) {
      return err(titleResult.error);
    }

    tab.rename(titleResult.value);
    await this.repository.save(tab);
    return ok(toTaskTabDto(tab));
  }
}
