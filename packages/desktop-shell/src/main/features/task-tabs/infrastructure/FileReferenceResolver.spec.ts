import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveFileReference } from './FileReferenceResolver';

describe('resolveFileReference', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'bento-ref-'));
    await mkdir(path.join(root, 'backend/start'), { recursive: true });
    await mkdir(path.join(root, 'frontend/src/views'), { recursive: true });
    await mkdir(path.join(root, 'node_modules/x/start'), { recursive: true });
    await writeFile(path.join(root, 'backend/start/routes.ts'), 'x');
    await writeFile(path.join(root, 'node_modules/x/start/routes.ts'), 'x');
    await writeFile(path.join(root, 'README.md'), 'x');
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  it('resolve arquivo direto da raiz com linha', async () => {
    const result = await resolveFileReference(root, 'README.md:12');
    expect(result).toEqual({ absolutePath: path.join(root, 'README.md'), isDirectory: false, line: 12 });
  });

  it('acha arquivo citado relativo a uma subpasta e ignora node_modules', async () => {
    const result = await resolveFileReference(root, 'start/routes.ts');
    expect(result.absolutePath).toBe(path.join(root, 'backend/start/routes.ts'));
  });

  it('reconhece pastas, com ou sem barra final', async () => {
    const withSlash = await resolveFileReference(root, 'src/views/');
    expect(withSlash).toEqual({ absolutePath: path.join(root, 'frontend/src/views'), isDirectory: true });
    const direct = await resolveFileReference(root, 'backend');
    expect(direct.isDirectory).toBe(true);
  });

  it('caminho inexistente não é pasta', async () => {
    const result = await resolveFileReference(root, 'nao/existe.ts');
    expect(result.isDirectory).toBe(false);
  });
});
