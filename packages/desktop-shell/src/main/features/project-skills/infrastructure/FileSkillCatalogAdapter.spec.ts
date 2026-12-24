import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FileSkillCatalogAdapter } from './FileSkillCatalogAdapter';
import { skillFolderHash } from './skillFolder';

const CATALOG_DIR = path.resolve(__dirname, '../../../../../resources/skills');

describe('catálogo de skills do Bento', () => {
  it('lê o catálogo do app com o hash de cada pasta', async () => {
    const skills = await new FileSkillCatalogAdapter(CATALOG_DIR).list();
    const abas = skills.find((skill) => skill.name === 'bento-abas');
    expect(abas?.version).toBeGreaterThan(0);
    expect(abas?.hash).toBe(await skillFolderHash(path.join(CATALOG_DIR, 'bento-abas')));
  });

  it('sem catálogo ou com nome fora do padrão falha alto (e tenta de novo na próxima)', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-catalog-'));
    const adapter = new FileSkillCatalogAdapter(dir);
    await expect(adapter.list()).rejects.toThrow(/não encontrado/);
    await fs.writeFile(path.join(dir, 'catalog.json'), JSON.stringify({ skills: [{ name: '../x', version: 1, summary: 'x' }] }));
    await expect(adapter.list()).rejects.toThrow();
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
});
