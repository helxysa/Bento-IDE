/** Asserção final de um fluxo: sem ela, "ok" só quer dizer que nenhum passo lançou erro. */
export type FlowCheck =
  | { readonly url_contains: string }
  | { readonly text_visible: string }
  | { readonly text_hidden: string };

/** Ferramenta que marca o passo de verificação no arquivo (as do bento-browser já começam com browser_verify_). */
export const CHECK_TOOL = 'verificação';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Código Playwright de uma asserção; os textos entram como literal JSON (nunca como código). */
export function checkCode(check: FlowCheck): string {
  if ('url_contains' in check) {
    return `await expect(page).toHaveURL(new RegExp(${JSON.stringify(escapeRegExp(check.url_contains))}));`;
  }
  if ('text_visible' in check) {
    return `await expect(page.getByText(${JSON.stringify(check.text_visible)}).first()).toBeVisible();`;
  }
  return `await expect(page.getByText(${JSON.stringify(check.text_hidden)})).toHaveCount(0);`;
}

/** O fluxo confere o resultado (asserção salva ou passo browser_verify_* gravado)? */
export function hasVerification(source: string): boolean {
  return /^\/\/ passo \d+ · (verificação|browser_verify_)/m.test(source) || /\bexpect\(/.test(source);
}
