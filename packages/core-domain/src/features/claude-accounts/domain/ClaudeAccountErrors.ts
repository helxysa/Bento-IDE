import { DomainError } from '../../../shared';

export class InvalidClaudeAccountLabelError extends DomainError {
  public constructor(message: string) {
    super('INVALID_CLAUDE_ACCOUNT_LABEL', message);
  }
}

export class DuplicateClaudeAccountLabelError extends DomainError {
  public constructor(label: string) {
    super('DUPLICATE_CLAUDE_ACCOUNT_LABEL', `Já existe uma conta Claude chamada "${label}".`);
  }
}

export class InvalidApiTokenError extends DomainError {
  public constructor(message: string) {
    super('INVALID_API_TOKEN', message);
  }
}

export class ClaudeAccountNotFoundError extends DomainError {
  public constructor(accountId: string) {
    super('CLAUDE_ACCOUNT_NOT_FOUND', `Conta Claude "${accountId}" não encontrada.`);
  }
}

export class SecretNotFoundError extends DomainError {
  public constructor(accountId: string) {
    super(
      'SECRET_NOT_FOUND',
      `Chave de API não encontrada no cofre seguro para a conta "${accountId}".`
    );
  }
}
