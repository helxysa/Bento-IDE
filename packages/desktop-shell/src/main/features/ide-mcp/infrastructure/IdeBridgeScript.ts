import { IDE_BRIDGE_METHODS, type IdeBridgeMethod } from '../application/IdeBridgeMethods';

export { IDE_BRIDGE_METHODS, type IdeBridgeMethod };

/**
 * Script executado na view do Theia: chama `window.__bentoIde.<método>(params)`. O método vem de
 * uma lista fixa e os parâmetros entram como JSON, nunca concatenados como código.
 */
export function buildIdeCallScript(method: IdeBridgeMethod, params: unknown): string {
  if (!IDE_BRIDGE_METHODS.includes(method)) {
    throw new Error('Método do IDE não permitido.');
  }
  return `(async () => {
    const api = window.__bentoIde;
    if (!api) { throw new Error('O IDE ainda está carregando.'); }
    return await api[${JSON.stringify(method)}](${JSON.stringify(params ?? {})});
  })()`;
}
