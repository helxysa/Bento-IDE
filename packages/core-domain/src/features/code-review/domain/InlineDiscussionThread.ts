import { DomainError, Entity, err, ok, type Result } from '../../../shared';
import { type CodeLineAnchor, type CodeLineAnchorSnapshot } from './CodeLineAnchor';

export class EmptyDiscussionMessageError extends DomainError {
  public constructor() {
    super('EMPTY_DISCUSSION_MESSAGE', 'A mensagem da discussão não pode estar vazia.');
  }
}

export type DiscussionAuthor = 'user' | 'agent';
export type DiscussionStatus = 'open' | 'resolved';

export interface DiscussionMessage {
  readonly id: string;
  readonly author: DiscussionAuthor;
  readonly content: string;
  readonly createdAt: string;
}

export interface InlineDiscussionThreadSnapshot {
  readonly id: string;
  readonly anchor: CodeLineAnchorSnapshot;
  readonly messages: ReadonlyArray<DiscussionMessage>;
  readonly status: DiscussionStatus;
  readonly createdAt: string;
}

export class InlineDiscussionThread extends Entity<string> {
  private readonly _anchor: CodeLineAnchor;
  private readonly _messages: DiscussionMessage[];
  private _status: DiscussionStatus;
  private readonly _createdAt: string;

  private constructor(props: {
    readonly id: string;
    readonly anchor: CodeLineAnchor;
    readonly messages: ReadonlyArray<DiscussionMessage>;
    readonly status: DiscussionStatus;
    readonly createdAt: string;
  }) {
    super(props.id);
    this._anchor = props.anchor;
    this._messages = [...props.messages];
    this._status = props.status;
    this._createdAt = props.createdAt;
  }

  public static create(params: {
    readonly id: string;
    readonly anchor: CodeLineAnchor;
    readonly firstMessageId: string;
    readonly firstMessageContent: string;
    readonly createdAt?: string;
  }): Result<InlineDiscussionThread, EmptyDiscussionMessageError> {
    const trimmed = params.firstMessageContent.trim();
    if (trimmed.length === 0) {
      return err(new EmptyDiscussionMessageError());
    }

    const timestamp = params.createdAt ?? new Date().toISOString();
    return ok(
      new InlineDiscussionThread({
        id: params.id,
        anchor: params.anchor,
        messages: [
          {
            id: params.firstMessageId,
            author: 'user',
            content: trimmed,
            createdAt: timestamp
          }
        ],
        status: 'open',
        createdAt: timestamp
      })
    );
  }

  public get anchor(): CodeLineAnchor {
    return this._anchor;
  }

  public get messages(): ReadonlyArray<DiscussionMessage> {
    return [...this._messages];
  }

  public get status(): DiscussionStatus {
    return this._status;
  }

  public addReply(
    messageId: string,
    author: DiscussionAuthor,
    content: string,
    createdAt: string = new Date().toISOString()
  ): Result<DiscussionMessage, EmptyDiscussionMessageError> {
    const trimmed = content.trim();
    if (trimmed.length === 0) {
      return err(new EmptyDiscussionMessageError());
    }

    const message: DiscussionMessage = {
      id: messageId,
      author,
      content: trimmed,
      createdAt
    };
    this._messages.push(message);
    return ok(message);
  }

  public resolve(): void {
    this._status = 'resolved';
  }

  public reopen(): void {
    this._status = 'open';
  }

  public toSnapshot(): InlineDiscussionThreadSnapshot {
    return {
      id: this.id,
      anchor: this._anchor.toSnapshot(),
      messages: [...this._messages],
      status: this._status,
      createdAt: this._createdAt
    };
  }
}
