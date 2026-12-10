import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Grupos dos Chromium cujo perfil fica em `profileRoot` (saída de `ps -eo pid=,pgid=,args=`). */
export function browserGroupsIn(psOutput: string, profileRoot: string): number[] {
  const marker = `--user-data-dir=${path.resolve(profileRoot)}/`;
  const groups = new Set<number>();
  for (const line of psOutput.split('\n')) {
    const [, pgid, ...args] = line.trim().split(/\s+/);
    if (pgid && Number(pgid) > 1 && args.some((arg) => arg.startsWith(marker))) {
      groups.add(Number(pgid));
    }
  }
  return [...groups];
}

/**
 * Abertura do Bento: o registro começa vazio, então todo Chromium com perfil em `profileRoot` é
 * sobra de um Bento que morreu à força (ou de teste que falhou). Mata os grupos e apaga os perfis.
 */
export async function reapOrphanBrowsers(profileRoot: string): Promise<number> {
  const { stdout } = await execFileAsync('/bin/ps', ['-eo', 'pid=,pgid=,args=']);
  const groups = browserGroupsIn(stdout, profileRoot);
  for (const pgid of groups) {
    try {
      process.kill(-pgid, 'SIGKILL');
    } catch {
      // grupo já saiu
    }
  }
  const profiles = await fs.readdir(profileRoot).catch(() => []);
  await Promise.all(profiles.map((name) => fs.rm(path.join(profileRoot, name), { recursive: true, force: true })));
  return groups.length;
}
