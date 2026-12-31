import fs from 'node:fs/promises';
import { z } from 'zod';
import { type RecipeStore, type RelaunchRecipe, type SeenServerStore } from '@bento/core-domain';
import { writeJsonAtomically } from '../../../shared/jsonFile';

const port = z.number().int().positive();
const recipesSchema = z.array(
  z.object({
    id: z.string().regex(/^[\w-]+$/),
    tabSession: z.string(),
    name: z.string(),
    folder: z.string(),
    argv: z.array(z.string()).min(1),
    nodeDir: z.string().nullable(),
    port: port.nullable(),
    ports: z.array(port)
  })
);
const seenSchema = z.array(z.string());

/** Arquivo ilegível ou de outro formato vale como vazio: o painel não depende dele. */
async function readList<T>(file: string, schema: z.ZodType<T[]>): Promise<T[]> {
  try {
    return schema.parse(JSON.parse(await fs.readFile(file, 'utf8')));
  } catch {
    return [];
  }
}

/** Uma gravação de cada vez, para duas não se apagarem. */
class Serial {
  private last: Promise<unknown> = Promise.resolve();

  public run(task: () => Promise<void>): Promise<void> {
    const next = this.last.then(task, task);
    this.last = next.catch(() => undefined);
    return next;
  }
}

/** Receitas para religar servidores, 0600 (R92). Só as que ainda têm a pasta são devolvidas. */
export class JsonFileRecipeStore implements RecipeStore {
  private readonly writes = new Serial();

  public constructor(private readonly file: string) {}

  public async all(): Promise<RelaunchRecipe[]> {
    const saved = await readList<RelaunchRecipe>(this.file, recipesSchema);
    const exists = await Promise.all(saved.map((recipe) => fs.stat(recipe.folder).then((stat) => stat.isDirectory(), () => false)));
    return saved.filter((_, index) => exists[index]);
  }

  public save(recipes: ReadonlyArray<RelaunchRecipe>): Promise<void> {
    if (recipes.length === 0) {
      return Promise.resolve();
    }
    return this.writes.run(async () => {
      const saved = new Map((await this.all()).map((recipe) => [recipe.id, recipe]));
      const before = JSON.stringify([...saved.values()]);
      recipes.forEach((recipe) => saved.set(recipe.id, recipe));
      // O painel lê a cada 10 s: nada muda, nada é gravado.
      if (JSON.stringify([...saved.values()]) !== before) {
        await writeJsonAtomically(this.file, [...saved.values()]);
      }
    });
  }

  public remove(id: string): Promise<void> {
    return this.writes.run(async () => writeJsonAtomically(this.file, (await this.all()).filter((recipe) => recipe.id !== id)));
  }
}

export class JsonFileSeenServerStore implements SeenServerStore {
  private readonly writes = new Serial();

  public constructor(
    private readonly file: string,
    private readonly kept = 500
  ) {}

  public async seen(): Promise<Set<string>> {
    return new Set(await readList<string>(this.file, seenSchema));
  }

  public mark(keys: ReadonlyArray<string>): Promise<void> {
    return this.writes.run(async () => {
      const saved = await this.seen();
      const added = keys.filter((key) => !saved.has(key));
      if (added.length > 0) {
        await writeJsonAtomically(this.file, [...saved, ...added].slice(-this.kept));
      }
    });
  }
}
