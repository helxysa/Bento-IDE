import { type FrontendApplication } from '@theia/core/lib/browser';
import { ShellLayoutRestorer } from '@theia/core/lib/browser/shell/shell-layout-restorer';
import { injectable } from '@theia/core/shared/inversify';

/**
 * O Theia abre sempre com o layout inicial do Bento: com a porta fixa (R67) a origem não muda mais
 * e o Theia passou a restaurar o layout guardado, que brigava com o painel do Claude (aparecia por
 * baixo e voltava encolhido). O painel e a largura são do Bento (R61/R62), nunca do layout salvo.
 */
@injectable()
export class BentoShellLayoutRestorer extends ShellLayoutRestorer {
  public override storeLayout(): void {
    // Nada a guardar: o próximo começo usa o layout inicial.
  }

  public override async restoreLayout(_app: FrontendApplication): Promise<boolean> {
    return false;
  }
}
