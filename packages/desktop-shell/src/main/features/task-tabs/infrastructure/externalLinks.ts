/**
 * Nome de janela que o terminal do Claude (extensão Bento no Theia, `BentoUrlLinkProvider`) usa
 * no `window.open` de um link http/https. Só esse pedido vai para o navegador do sistema.
 */
export const BENTO_EXTERNAL_FRAME = 'bento-external-link';

export type WindowOpenDecision =
  | { readonly action: 'external'; readonly url: string }
  | { readonly action: 'deny' }
  | { readonly action: 'default' };

/** Controle C0, espaço, DEL e controle C1. */
function hasControlOrSpace(raw: string): boolean {
  return [...raw].some((char) => {
    const code = char.charCodeAt(0);
    return code <= 0x20 || (code >= 0x7f && code <= 0x9f);
  });
}

/** URL http/https bem formada, sem caractere de controle, sem usuário/senha embutidos. */
export function safeExternalUrl(raw: string): string | null {
  if (hasControlOrSpace(raw)) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const httpLike = url.protocol === 'http:' || url.protocol === 'https:';
  return httpLike && url.hostname.length > 0 && !url.username && !url.password ? url.toString() : null;
}

/**
 * `window.open` da view do Theia: pedido do terminal com URL segura abre no navegador do sistema;
 * pedido do terminal com qualquer outra coisa é negado; o resto segue o comportamento de sempre.
 */
export function decideWindowOpen(details: { readonly url: string; readonly frameName: string }): WindowOpenDecision {
  if (details.frameName !== BENTO_EXTERNAL_FRAME) {
    return { action: 'default' };
  }
  const url = safeExternalUrl(details.url);
  return url ? { action: 'external', url } : { action: 'deny' };
}
