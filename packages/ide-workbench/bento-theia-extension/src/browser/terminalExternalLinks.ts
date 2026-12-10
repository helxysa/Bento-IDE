import type { TerminalLink } from '@theia/terminal/lib/browser/terminal-link-provider';

/**
 * Nome de janela do `window.open` que o main do Bento reconhece (`externalLinks.ts` no
 * desktop-shell): valida a URL e abre no navegador do sistema com `shell.openExternal`.
 */
export const BENTO_EXTERNAL_FRAME = 'bento-external-link';

/** Só o texto que começa com `http://` ou `https://` (um `localhost:3000` solto fica como sempre). */
export function isExplicitHttpLink(text: string): boolean {
  return /^https?:\/\//i.test(text);
}

/** Troca só o clique dos links http/https; os outros links do terminal ficam como estão. */
export function routeHttpLinks(line: string, links: ReadonlyArray<TerminalLink>, openExternal: (url: string) => void): TerminalLink[] {
  return links.map((link) => {
    const text = line.substring(link.startIndex, link.startIndex + link.length);
    return isExplicitHttpLink(text) ? { ...link, handle: async () => openExternal(text) } : link;
  });
}
