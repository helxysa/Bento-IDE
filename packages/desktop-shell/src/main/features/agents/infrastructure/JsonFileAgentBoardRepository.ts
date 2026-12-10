import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { type AgentBoardRepository } from '@bento/core-domain';
import { isFileNotFound } from '../../../shared/fsErrors';
import { writeJsonAtomically } from '../../../shared/jsonFile';

const WORKSPACE_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** O mínimo de uma cena do Excalidraw; o resto (elementos, imagens) é dele. */
const sceneSchema = z.object({ type: z.literal('excalidraw'), elements: z.array(z.unknown()) }).passthrough();

/** Um `<workspaceId>.excalidraw` por workspace (0600, pasta 0700); abre também no excalidraw.com. */
export class JsonFileAgentBoardRepository implements AgentBoardRepository {
  public constructor(private readonly directory: string) {}

  public async load(workspaceId: string): Promise<string | null> {
    const file = this.fileFor(workspaceId);
    try {
      const raw = await fs.readFile(file, 'utf-8');
      sceneSchema.parse(JSON.parse(raw));
      return raw;
    } catch (error: unknown) {
      if (isFileNotFound(error)) {
        return null;
      }
      // Sem ecoar o conteúdo: a mensagem do JSON.parse traz um pedaço do arquivo.
      throw new Error(`Quadro de agentes corrompido ou com formato inválido em "${file}".`);
    }
  }

  public async save(workspaceId: string, scene: string): Promise<void> {
    const file = this.fileFor(workspaceId);
    const parsed = sceneSchema.safeParse(safeJson(scene));
    if (!parsed.success) {
      throw new Error('Quadro de agentes com formato inválido; nada foi gravado.');
    }
    await writeJsonAtomically(file, parsed.data);
  }

  private fileFor(workspaceId: string): string {
    if (!WORKSPACE_ID.test(workspaceId)) {
      throw new Error('Id de workspace inválido para o quadro de agentes.');
    }
    return path.join(this.directory, `${workspaceId}.excalidraw`);
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
