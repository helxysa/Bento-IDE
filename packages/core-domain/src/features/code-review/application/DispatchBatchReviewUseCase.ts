import { type InlineDiscussionThread } from '../domain/InlineDiscussionThread';
import { SendDiscussionToAgentUseCase } from './SendDiscussionToAgentUseCase';

export interface BatchReviewPromptOutput {
  readonly openThreadCount: number;
  readonly prompt: string;
}

export class DispatchBatchReviewUseCase {
  public constructor(
    private readonly singleFormatter: SendDiscussionToAgentUseCase = new SendDiscussionToAgentUseCase()
  ) {}

  public execute(threads: ReadonlyArray<InlineDiscussionThread>): BatchReviewPromptOutput {
    const openThreads = threads.filter((thread) => thread.status === 'open');
    if (openThreads.length === 0) {
      return { openThreadCount: 0, prompt: '' };
    }

    const sections = openThreads.map(
      (thread, index) => `### Comentário ${index + 1}\n${this.singleFormatter.execute(thread)}`
    );

    return {
      openThreadCount: openThreads.length,
      prompt: [
        `Batch Review (${openThreads.length} discussão(ões) aberta(s)):`,
        ...sections
      ].join('\n\n')
    };
  }
}
