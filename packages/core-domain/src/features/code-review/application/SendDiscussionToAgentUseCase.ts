import { type InlineDiscussionThread } from '../domain/InlineDiscussionThread';

export class SendDiscussionToAgentUseCase {
  public execute(thread: InlineDiscussionThread): string {
    const rangeLabel = thread.anchor.formatRangeLabel();
    const snippet = thread.anchor.selectedSnippet.trim();
    const history = thread.messages
      .map((msg) => `${msg.author === 'user' ? 'Usuário' : 'Agente'}: ${msg.content}`)
      .join('\n');

    return [
      `Discussão inline em \`${rangeLabel}\`:`,
      snippet.length > 0 ? `\`\`\`\n${snippet}\n\`\`\`` : '',
      history
    ]
      .filter((section) => section.length > 0)
      .join('\n\n');
  }
}
