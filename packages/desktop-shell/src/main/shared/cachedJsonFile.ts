import { type Stats } from 'node:fs';
import fs from 'node:fs/promises';
import { writeJsonAtomicallyWithStats } from './jsonFile';

/** Mesmo arquivo = mesmo inode, tamanho e data (a gravação atômica troca o inode). */
function versionOf(stats: Stats): string {
  return `${stats.ino}:${stats.size}:${stats.mtimeMs}`;
}

/**
 * Arquivo JSON lido uma vez e relido só quando muda no disco (outro processo, edição à mão).
 * Não conhece campos: guarda o que `parse` (o schema do repositório) devolve. Gravar continua
 * atômico e já deixa em memória o que foi gravado. Arquivo ausente: o erro do `stat` sobe como antes.
 */
export class MtimeCachedJsonFile<T> {
  private cached: { readonly version: string; readonly value: T } | null = null;

  public constructor(
    private readonly filePath: string,
    private readonly parse: (raw: unknown) => T
  ) {}

  public async read(): Promise<T> {
    const stats = await fs.stat(this.filePath).catch((error: unknown) => {
      this.cached = null;
      throw error;
    });
    const version = versionOf(stats);
    if (this.cached?.version === version) {
      return this.cached.value;
    }
    const value = this.parse(JSON.parse(await fs.readFile(this.filePath, 'utf-8')));
    this.cached = { version, value };
    return value;
  }

  public async write(payload: unknown): Promise<void> {
    this.cached = null;
    const written = await writeJsonAtomicallyWithStats(this.filePath, payload);
    this.cached = { version: versionOf(written), value: this.parse(JSON.parse(JSON.stringify(payload))) };
  }
}
