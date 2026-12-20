import fs from 'node:fs/promises';
import path from 'node:path';

/** Pasta das gravações (vídeo, GIF e prints) dentro da pasta da aba. */
const RECORDINGS_RELATIVE_DIR = path.join('.bento', 'gravacoes');

/**
 * Cria `<aba>/.bento/gravacoes` com um `.gitignore` que ignora a `.bento` inteira: gravação nunca
 * aparece no git nem deixa a worktree "com alterações" (o X da aba não pede confirmação por ela).
 */
export async function ensureRecordingsFolder(workspaceDirectory: string): Promise<string> {
  const bentoDir = path.join(workspaceDirectory, '.bento');
  const recordings = path.join(workspaceDirectory, RECORDINGS_RELATIVE_DIR);
  await fs.mkdir(recordings, { recursive: true });
  const ignore = path.join(bentoDir, '.gitignore');
  if (!(await fs.access(ignore).then(() => true, () => false))) {
    await fs.writeFile(ignore, '*\n');
  }
  return recordings;
}
