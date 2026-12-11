import path from 'node:path';
import { type FileChangeSnapshot, type WorktreeDiffGateway } from '@bento/core-domain';
import { listEnvironmentCheckouts } from '../../../shared/environmentDirectory';

interface Routed {
  readonly directory: string;
  readonly checkout: string;
  readonly innerPath: string;
}

function withPrefix(checkout: string, snapshot: FileChangeSnapshot): FileChangeSnapshot {
  return { ...snapshot, relativePath: `${checkout}/${snapshot.relativePath}` };
}

/**
 * Revisão no ambiente da pasta mãe: junta o diff de cada worktree com o caminho do repositório na
 * frente (`backend/src/x.ts`) e manda aceitar/rejeitar para o repositório certo. Fora de ambiente,
 * repassa direto: a aba de repositório único não muda.
 */
export class EnvironmentDiffAdapter implements WorktreeDiffGateway {
  public constructor(private readonly inner: WorktreeDiffGateway) {}

  public async listChangedFiles(workspaceDirectory: string): Promise<ReadonlyArray<FileChangeSnapshot>> {
    const checkouts = await listEnvironmentCheckouts(workspaceDirectory);
    if (checkouts.length === 0) {
      return this.inner.listChangedFiles(workspaceDirectory);
    }
    const lists = await Promise.all(
      checkouts.map(async (checkout) =>
        (await this.inner.listChangedFiles(path.join(workspaceDirectory, checkout))).map((item) => withPrefix(checkout, item))
      )
    );
    return lists.flat();
  }

  public async getFileChange(workspaceDirectory: string, relativePath: string): Promise<FileChangeSnapshot | null> {
    const routed = await this.route(workspaceDirectory, relativePath);
    if (!routed) {
      return this.inner.getFileChange(workspaceDirectory, relativePath);
    }
    const snapshot = await this.inner.getFileChange(routed.directory, routed.innerPath);
    return snapshot ? withPrefix(routed.checkout, snapshot) : null;
  }

  public async acceptFile(workspaceDirectory: string, relativePath: string): Promise<void> {
    const routed = await this.route(workspaceDirectory, relativePath);
    await (routed
      ? this.inner.acceptFile(routed.directory, routed.innerPath)
      : this.inner.acceptFile(workspaceDirectory, relativePath));
  }

  public async rejectFile(workspaceDirectory: string, relativePath: string): Promise<void> {
    const routed = await this.route(workspaceDirectory, relativePath);
    await (routed
      ? this.inner.rejectFile(routed.directory, routed.innerPath)
      : this.inner.rejectFile(workspaceDirectory, relativePath));
  }

  public async acceptAll(workspaceDirectory: string): Promise<void> {
    const checkouts = await listEnvironmentCheckouts(workspaceDirectory);
    if (checkouts.length === 0) {
      await this.inner.acceptAll(workspaceDirectory);
      return;
    }
    for (const checkout of checkouts) {
      await this.inner.acceptAll(path.join(workspaceDirectory, checkout));
    }
  }

  /** No ambiente, todas as worktrees estão na mesma `bento/<ambiente>`. */
  public async currentBranch(workspaceDirectory: string): Promise<string | null> {
    const [first] = await listEnvironmentCheckouts(workspaceDirectory);
    return this.inner.currentBranch(first ? path.join(workspaceDirectory, first) : workspaceDirectory);
  }

  /** Caminho do ambiente → worktree do repositório + caminho dentro dela; null fora de ambiente. */
  private async route(workspaceDirectory: string, relativePath: string): Promise<Routed | null> {
    const checkouts = await listEnvironmentCheckouts(workspaceDirectory);
    const checkout = checkouts.find((item) => relativePath.startsWith(`${item}/`));
    if (!checkout) {
      return null;
    }
    return {
      directory: path.join(workspaceDirectory, checkout),
      checkout,
      innerPath: relativePath.slice(checkout.length + 1)
    };
  }
}
