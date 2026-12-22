import { DomainError } from '../../../shared';

export class InvalidWorkspaceNameError extends DomainError {
  public constructor(message: string) {
    super('INVALID_WORKSPACE_NAME', message);
  }
}

export class InvalidProjectPathError extends DomainError {
  public constructor(message: string) {
    super('INVALID_PROJECT_PATH', message);
  }
}

export class DuplicateWorkspaceNameError extends DomainError {
  public constructor(name: string) {
    super('DUPLICATE_WORKSPACE_NAME', `Já existe uma Workspace chamada "${name}".`);
  }
}

export class DuplicateProjectPathError extends DomainError {
  public constructor(folderPath: string) {
    super(
      'DUPLICATE_PROJECT_PATH',
      `A pasta "${folderPath}" já está vinculada a esta Workspace.`
    );
  }
}

export class WorkspaceNotFoundError extends DomainError {
  public constructor(workspaceId: string) {
    super('WORKSPACE_NOT_FOUND', `Workspace "${workspaceId}" não encontrada.`);
  }
}

export class ProjectNotFoundError extends DomainError {
  public constructor(projectId: string) {
    super('PROJECT_NOT_FOUND', `Projeto "${projectId}" não encontrado na Workspace.`);
  }
}

export class InvalidWorkspaceOrderError extends DomainError {
  public constructor() {
    super('INVALID_WORKSPACE_ORDER', 'A nova ordem precisa ter todos os workspaces, cada um uma vez.');
  }
}
