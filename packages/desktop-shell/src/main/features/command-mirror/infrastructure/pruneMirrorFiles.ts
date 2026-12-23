import fs from 'node:fs/promises';
import path from 'node:path';
import { type TerminalSessionGateway } from '@bento/core-domain';

/** Na abertura do app: tira arquivos de espelho sem terminal (o Bento fechou no meio de um comando). */
export async function pruneMirrorFiles(directory: string, terminals: Pick<TerminalSessionGateway, 'listSessions'>): Promise<void> {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const alive = new Set(await terminals.listSessions());
  for (const name of await fs.readdir(directory).catch(() => [])) {
    if (!alive.has(name.replace(/\.log(\.done)?$/, ''))) {
      await fs.rm(path.join(directory, name), { force: true });
    }
  }
}
