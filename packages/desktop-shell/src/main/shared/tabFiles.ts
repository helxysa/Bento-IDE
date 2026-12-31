import fs from 'node:fs/promises';
import path from 'node:path';

/** Id de aba (UUID): só nome neste formato é arquivo de aba; o resto da pasta nunca é apagado. */
export const TAB_ID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Apaga os arquivos que casam com `name` (o 1º grupo é o id da aba) e cuja aba `keep` recusa. */
export async function pruneTabFiles(directory: string, name: RegExp, keep: (tabId: string) => boolean): Promise<void> {
  const files = await fs.readdir(directory).catch(() => []);
  const stale = files.filter((file) => {
    const tabId = name.exec(file)?.[1];
    return tabId !== undefined && !keep(tabId);
  });
  await Promise.all(stale.map((file) => fs.rm(path.join(directory, file), { force: true })));
}
