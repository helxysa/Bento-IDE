import { nextFreeDebugPort } from '@bento/core-domain';
import { type LazyCdpProxy } from './LazyCdpProxy';

/** O Windows reserva blocos de 100 portas (Hyper-V, WinNAT, Docker), às vezes vários seguidos. */
const MAX_REFUSED = 1000;

export interface PortCallers {
  readonly ofOtherTabs: () => Promise<ReadonlyArray<number>>;
  /** As que o Claude vivo desta aba chama: ele só conhece outra quando é reaberto. */
  readonly ofLiveClaude: () => Promise<ReadonlyArray<number>>;
}

/** Negada nunca vai abrir; ocupada pode liberar, e o Claude vivo que a chama fica à espera dela. */
async function canMove(error: unknown, port: number, callers: PortCallers): Promise<boolean> {
  const { code } = error as NodeJS.ErrnoException;
  return code === 'EACCES' || (code === 'EADDRINUSE' && !(await callers.ofLiveClaude()).includes(port));
}

/**
 * Abre o proxy da aba. Com a porta negada pelo sistema ou ocupada por outro programa, a aba fica com
 * a próxima que abrir, fora as de outras abas.
 */
export async function listenOnAllowedPort(
  entry: { port: number; proxy: LazyCdpProxy | null },
  proxyFor: (port: number) => LazyCdpProxy,
  callers: PortCallers
): Promise<void> {
  let taken: ReadonlyArray<number> | null = null;
  for (let attempt = 0; attempt <= MAX_REFUSED; attempt += 1) {
    const proxy = proxyFor(entry.port);
    entry.proxy = proxy;
    try {
      return await proxy.listen();
    } catch (error: unknown) {
      entry.proxy = null;
      if (!(await canMove(error, entry.port, callers))) {
        throw error;
      }
      taken ??= await callers.ofOtherTabs();
      entry.port = nextFreeDebugPort(entry.port + 1, taken);
    }
  }
  throw new Error('O sistema negou as portas do navegador desta aba.');
}
