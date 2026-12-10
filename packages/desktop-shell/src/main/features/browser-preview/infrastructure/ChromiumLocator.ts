import { constants, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BUILD_PATTERN = /^chromium-(\d+)$/;
const BINARY_DIRS = ['chrome-linux64', 'chrome-linux'];

async function isExecutable(file: string): Promise<boolean> {
  return fs.access(file, constants.X_OK).then(() => true, () => false);
}

/** Ordena os builds do cache do Playwright do mais novo para o mais antigo. */
export function sortBuilds(entries: ReadonlyArray<string>): string[] {
  return entries
    .filter((name) => BUILD_PATTERN.test(name))
    .sort((a, b) => Number(BUILD_PATTERN.exec(b)?.[1]) - Number(BUILD_PATTERN.exec(a)?.[1]));
}

/** Usa o Chromium que o Playwright já baixou; `BENTO_BROWSER_PATH` sobrescreve. */
export async function findChromiumBinary(
  env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir()
): Promise<string | null> {
  if (env.BENTO_BROWSER_PATH) {
    return (await isExecutable(env.BENTO_BROWSER_PATH)) ? env.BENTO_BROWSER_PATH : null;
  }
  const root = env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(home, '.cache', 'ms-playwright');
  const entries = await fs.readdir(root).catch(() => [] as string[]);
  for (const build of sortBuilds(entries)) {
    for (const dir of BINARY_DIRS) {
      const candidate = path.join(root, build, dir, 'chrome');
      if (await isExecutable(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}
