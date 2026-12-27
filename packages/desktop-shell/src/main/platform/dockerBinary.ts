import fs from 'node:fs';
import path from 'node:path';
import { type Env, windowsPathFolders } from './windowsFolders';

/**
 * No Windows, sempre o caminho completo: o nome sozinho abriria primeiro um `docker.exe` da pasta em que o
 * comando roda, que pode ser a de um repositório. Sem Docker no PATH, o da instalação padrão: se ele não
 * existir, a chamada falha como sempre.
 */
export function locateDocker(platform: NodeJS.Platform, env: Env, exists: (file: string) => boolean = fs.existsSync): string {
  if (platform !== 'win32') {
    return 'docker';
  }
  const standard = path.win32.join(env['ProgramFiles'] || 'C:\\Program Files', 'Docker', 'Docker', 'resources', 'bin');
  const candidates = windowsPathFolders(env).map((folder) => path.win32.join(folder, 'docker.exe'));
  return candidates.find((file) => exists(file)) ?? path.win32.join(standard, 'docker.exe');
}
