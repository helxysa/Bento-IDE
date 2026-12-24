import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { BENTO_SKILL_NAME, type CatalogSkill, type SkillCatalogGateway } from '@bento/core-domain';
import { skillFolderHash } from './skillFolder';

const catalogSchema = z.object({
  skills: z.array(
    z.object({
      name: z.string().regex(BENTO_SKILL_NAME).max(64),
      version: z.number().int().positive(),
      summary: z.string().min(1).max(300)
    })
  )
});

/**
 * Catálogo que vem com o app (`resources/skills`: `catalog.json` + uma pasta por skill com o
 * `SKILL.md`). Lido uma vez: o catálogo só muda com uma versão nova do Bento.
 */
export class FileSkillCatalogAdapter implements SkillCatalogGateway {
  private cached: Promise<ReadonlyArray<CatalogSkill>> | null = null;

  public constructor(private readonly catalogDir: string) {}

  public list(): Promise<ReadonlyArray<CatalogSkill>> {
    this.cached ??= this.read().catch((error: unknown) => {
      this.cached = null;
      throw error;
    });
    return this.cached;
  }

  /** Pasta da skill no catálogo (fonte da cópia ao instalar). */
  public folderOf(name: string): string {
    return path.join(this.catalogDir, name);
  }

  private async read(): Promise<ReadonlyArray<CatalogSkill>> {
    const raw = await fs.readFile(path.join(this.catalogDir, 'catalog.json'), 'utf-8').catch(() => {
      throw new Error(`Catálogo de skills do Bento não encontrado em ${this.catalogDir}.`);
    });
    const { skills } = catalogSchema.parse(JSON.parse(raw));
    return Promise.all(skills.map(async (skill) => ({ ...skill, hash: await skillFolderHash(this.folderOf(skill.name)) })));
  }
}
