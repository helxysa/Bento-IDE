import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/** Grava JSON sem deixar arquivo pela metade: temporário 0600 na mesma pasta (0700) e rename. */
export async function writeJsonAtomically(filePath: string, payload: unknown): Promise<void> {
  const parentDir = path.dirname(filePath);
  await fs.mkdir(parentDir, { recursive: true, mode: 0o700 });
  const tempPath = path.join(parentDir, `.${path.basename(filePath)}.${crypto.randomUUID()}.tmp`);
  await fs.writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf-8', mode: 0o600 });
  await fs.rename(tempPath, filePath);
}
