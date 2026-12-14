import { type LabelProviderContribution } from '@theia/core/lib/browser';
import URI from '@theia/core/lib/common/uri';
import { injectable } from '@theia/core/shared/inversify';

/**
 * Arquivo aberto pelo Claude fora da pasta da aba: o nome na aba do editor diz de onde ele vem
 * ("tasks.py · worktrees/FL-1 · branch fix/x"). Só guarda o que está aberto; a entrada sai quando
 * a aba do editor fecha. Não adiciona pasta ao workspace (sem watcher nem indexação).
 */
@injectable()
export class BentoExternalFileLabels implements LabelProviderContribution {
  private readonly origins = new Map<string, string>();

  public remember(uri: URI, origin: string): void {
    this.origins.set(uri.toString(), origin);
  }

  public forget(uri: URI): void {
    this.origins.delete(uri.toString());
  }

  public canHandle(element: object): number {
    return element instanceof URI && this.origins.has(element.toString()) ? 200 : 0;
  }

  public getName(element: object): string | undefined {
    const origin = element instanceof URI ? this.origins.get(element.toString()) : undefined;
    return origin && element instanceof URI ? `${element.path.base} · ${origin}` : undefined;
  }
}
