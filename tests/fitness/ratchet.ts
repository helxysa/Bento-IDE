import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';

const BASELINE_DIR = path.join(__dirname, 'baselines');

/**
 * Lista de exceções que só diminui. Violação nova falha; exceção que deixou de existir também
 * falha (tire da lista). `FITNESS_UPDATE_BASELINE=1` regrava a lista — só para criar a regra.
 */
export function expectWithinBaseline(name: string, current: ReadonlyArray<string>): void {
  const file = path.join(BASELINE_DIR, `${name}.json`);
  const sorted = [...new Set(current)].sort();
  if (process.env.FITNESS_UPDATE_BASELINE === '1') {
    fs.mkdirSync(BASELINE_DIR, { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
    return;
  }
  const baseline: string[] = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf-8')) as string[]) : [];
  expect({ novas: sorted.filter((item) => !baseline.includes(item)) }).toEqual({ novas: [] });
  expect({ corrigidasTireDaLista: baseline.filter((item) => !sorted.includes(item)) }).toEqual({
    corrigidasTireDaLista: []
  });
}
