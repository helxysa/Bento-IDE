import fs from 'node:fs/promises';
import path from 'node:path';
import { type ProjectResourcesDto, type ResourcesReadingStore } from '@bento/core-domain';
import { z } from 'zod';
import { writeJsonAtomically } from '../../../shared/jsonFile';

const VERSION = 1;
/** Forma mínima para não mostrar lixo: leitura de outra versão ou quebrada é ignorada (a tela lê de novo). */
const readingSchema = z.object({
  version: z.literal(VERSION),
  reading: z
    .object({
      generatedAt: z.string(),
      projectRoot: z.string(),
      worktrees: z.array(z.unknown()),
      docker: z.object({ available: z.boolean() }).passthrough(),
      reclaim: z.array(z.unknown())
    })
    .passthrough()
});

/**
 * Última leitura da tela Recursos de cada projeto, em `<config>/resources-readings/<projeto>.json`
 * (0600, pasta 0700): abrir a tela mostra ela na hora e a leitura nova chega por trás. Só nomes,
 * caminhos e tamanhos; nunca credencial nem conteúdo de conversa (R18). Em memória também.
 */
export class JsonFileResourcesReadingRepository implements ResourcesReadingStore<ProjectResourcesDto> {
  private readonly memory = new Map<string, ProjectResourcesDto>();

  public constructor(private readonly directory: string) {}

  public async load(projectId: string): Promise<ProjectResourcesDto | null> {
    const cached = this.memory.get(projectId);
    if (cached) {
      return cached;
    }
    const raw = await fs.readFile(this.fileOf(projectId), 'utf-8').catch(() => null);
    const parsed = raw === null ? null : readingSchema.safeParse(safeJson(raw));
    if (!parsed?.success) {
      return null;
    }
    const reading = parsed.data.reading as unknown as ProjectResourcesDto;
    this.memory.set(projectId, reading);
    return reading;
  }

  public async save(projectId: string, reading: ProjectResourcesDto): Promise<void> {
    this.memory.set(projectId, reading);
    await writeJsonAtomically(this.fileOf(projectId), { version: VERSION, reading });
  }

  private fileOf(projectId: string): string {
    return path.join(this.directory, `${projectId.replace(/[^A-Za-z0-9_-]/g, '_')}.json`);
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
