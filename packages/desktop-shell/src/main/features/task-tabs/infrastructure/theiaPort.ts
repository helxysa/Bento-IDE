import fs from 'node:fs/promises';
import net from 'node:net';
import { writeJsonAtomically } from '../../../shared/jsonFile';

/** Tenta escutar na porta (só 127.0.0.1, R14); `0` = o sistema sorteia uma livre. Devolve a porta ou null se ocupada. */
function listenOnce(port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', () => resolve(null));
    server.listen(port, '127.0.0.1', () => {
      const address = server.address();
      const bound = address && typeof address !== 'string' ? address.port : null;
      server.close(() => resolve(bound));
    });
  });
}

export async function findFreePort(): Promise<number> {
  const port = await listenOnce(0);
  if (port === null) {
    throw new Error('Falha ao alocar porta local para o Theia.');
  }
  return port;
}

async function readPreferredPort(portFile: string): Promise<number | null> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(portFile, 'utf-8'));
    const port = (parsed as { port?: unknown } | null)?.port;
    return typeof port === 'number' && Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : null;
  } catch {
    return null;
  }
}

export interface TheiaPortChoice {
  readonly port: number;
  /** `preferred`: a gravada estava livre; `new`: não havia (ou estava ocupada) e uma nova foi sorteada e gravada. */
  readonly source: 'preferred' | 'new';
}

/**
 * Porta do Theia estável entre aberturas: a mesma origem (`127.0.0.1:<porta>`) mantém o cache HTTP e
 * V8 do `bundle.js` e o layout do Theia. Sorteia só se a gravada estiver ocupada, e grava a nova (0600).
 */
export async function pickTheiaPort(portFile: string): Promise<TheiaPortChoice> {
  const preferred = await readPreferredPort(portFile);
  if (preferred !== null && (await listenOnce(preferred)) === preferred) {
    return { port: preferred, source: 'preferred' };
  }
  const port = await findFreePort();
  await writeJsonAtomically(portFile, { version: 1, port }).catch(() => undefined);
  return { port, source: 'new' };
}
