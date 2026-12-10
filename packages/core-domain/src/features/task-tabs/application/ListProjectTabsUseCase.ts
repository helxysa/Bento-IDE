import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TaskTabDto, toTaskTabDto } from './TaskTabDto';

export class ListProjectTabsUseCase {
  public constructor(private readonly repository: TaskTabRepository) {}

  public async execute(projectId: string): Promise<ReadonlyArray<TaskTabDto>> {
    const tabs = await this.repository.findByProject(projectId);
    return [...tabs]
      .sort((left, right) => left.index - right.index)
      .map(toTaskTabDto);
  }
}
