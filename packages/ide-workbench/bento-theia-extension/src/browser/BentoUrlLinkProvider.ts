import { injectable } from '@theia/core/shared/inversify';
import type { TerminalLink } from '@theia/terminal/lib/browser/terminal-link-provider';
import { UrlLinkProvider } from '@theia/terminal/lib/browser/terminal-url-link-provider';
import { BENTO_EXTERNAL_FRAME, routeHttpLinks } from './terminalExternalLinks.js';

/**
 * Ctrl+click em `http://`/`https://` no terminal abre no navegador do sistema. Antes ia para o
 * `window.open` padrão do Theia e o Electron abria uma janela própria com o site. O main valida a
 * URL (`setWindowOpenHandler`) e só aceita http/https; os outros links do terminal não mudam.
 */
@injectable()
export class BentoUrlLinkProvider extends UrlLinkProvider {
  protected override matchUrlLinks(line: string): TerminalLink[] {
    return routeHttpLinks(line, super.matchUrlLinks(line), openExternally);
  }

  protected override matchLocalhostLinks(line: string): TerminalLink[] {
    return routeHttpLinks(line, super.matchLocalhostLinks(line), openExternally);
  }
}

function openExternally(url: string): void {
  // O main nega a janela e chama `shell.openExternal`; nada abre dentro do Electron.
  window.open(url, BENTO_EXTERNAL_FRAME);
}
