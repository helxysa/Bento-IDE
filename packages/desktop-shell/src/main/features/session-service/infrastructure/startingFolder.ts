import fs from 'node:fs/promises';
import os from 'node:os';
import { type SessionLaunch } from './sessionProtocol';

/** Com caminho maior, o Windows não abre programa nenhum na pasta. */
const MAX_FOLDER_LENGTH = 258;

async function problemOf(folder: string): Promise<string | null> {
  if (folder.length > MAX_FOLDER_LENGTH) {
    return 'tem um caminho comprido demais para o Windows';
  }
  return (await fs.stat(folder).then((stat) => stat.isDirectory(), () => false)) ? null : 'não existe mais';
}

/** Onde os programas da sessão abrem. Como o tmux: melhor um terminal na pasta da pessoa do que nenhum. */
export async function startingFolder({ cwd, steps }: SessionLaunch): Promise<{ readonly folder: string; readonly notice: string }> {
  const problem = steps.length > 0 ? await problemOf(cwd) : null;
  const home = os.homedir();
  return problem ? { folder: home, notice: `A pasta ${cwd} ${problem}. O terminal abriu em ${home}.\n\n` } : { folder: cwd, notice: '' };
}
