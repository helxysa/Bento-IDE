import { injectable } from '@theia/core/shared/inversify';
import { MonacoTextmateService } from '@theia/monaco/lib/browser/textmate/monaco-textmate-service';
import { MonacoThemeRegistry } from '@theia/monaco/lib/browser/textmate/monaco-theme-registry';
import { DRACULA_THEME } from './draculaTheme.js';

/**
 * Dracula por cima do `dark-theia` (tema escuro padrão) antes de o serviço TextMate ler as cores:
 * o registro gera junto as regras do Monaco e o mapa de cores das gramáticas das extensões.
 */
@injectable()
export class BentoTextmateService extends MonacoTextmateService {
  public override initialize(): void {
    this.monacoThemeRegistry.register(
      structuredClone(DRACULA_THEME),
      {},
      MonacoThemeRegistry.DARK_DEFAULT_THEME,
      'vs-dark'
    );
    super.initialize();
  }
}
