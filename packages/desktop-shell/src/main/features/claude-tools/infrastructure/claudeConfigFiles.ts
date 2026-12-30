import fs from 'node:fs/promises';
import path from 'node:path';
import { isFileNotFound } from '../../../shared/fsErrors';

/** O que o Bento acrescentou numa conta: só isso ele atualiza ou tira depois. */
export interface ProjectionManifest {
  readonly plugins: ReadonlyArray<string>;
  readonly skills: ReadonlyArray<string>;
}

export const MANIFEST_FILE = '.bento-tools.json';
export const REGISTRY_FILE = path.join('plugins', 'installed_plugins.json');
export const MARKETPLACES_FILE = path.join('plugins', 'known_marketplaces.json');

export type JsonObject = Record<string, unknown>;

export function objectOf(value: unknown): JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as JsonObject) : {};
}

/** Arquivo que não existe vale vazio; arquivo estragado vira aviso, nunca é regravado por cima. */
export async function readJsonObject(file: string, warnings?: string[]): Promise<JsonObject | null> {
  try {
    return objectOf(JSON.parse(await fs.readFile(file, 'utf-8')));
  } catch (error: unknown) {
    if (isFileNotFound(error)) {
      return {};
    }
    warnings?.push(`Não foi possível ler "${file}".`);
    return null;
  }
}

/** Mesma pasta? No Windows o Claude já a escreveu com `/` e com `\\`, e a caixa das letras não conta. */
export const samePlace = (left: string, right: string): boolean => path.relative(left, right) === '';

export async function readManifest(configDir: string): Promise<ProjectionManifest> {
  const raw = (await readJsonObject(path.join(configDir, MANIFEST_FILE))) ?? {};
  const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  return { plugins: list(raw['plugins']), skills: list(raw['skills']) };
}
