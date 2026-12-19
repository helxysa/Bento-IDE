/** Trecho alterado: no arquivo atual, `added` linhas a partir de `start` (0-based) substituem `removed`. */
export interface LineHunk {
  readonly start: number;
  readonly added: number;
  readonly removed: readonly string[];
}

/** Acima disto (linhas do meio, antes × depois) não compara linha a linha: vira um trecho só. */
const MAX_CELLS = 1_500_000;

function commonEdges(a: readonly string[], b: readonly string[]): { prefix: number; suffix: number } {
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (suffix < a.length - prefix && suffix < b.length - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) {
    suffix += 1;
  }
  return { prefix, suffix };
}

/** Tabela da maior subsequência comum, de trás para frente (lcs[i][j] = de a[i..] e b[j..]). */
function lcsTable(a: readonly string[], b: readonly string[]): Uint32Array {
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i * width + j] =
        a[i] === b[j] ? (table[(i + 1) * width + j + 1] ?? 0) + 1 : Math.max(table[(i + 1) * width + j] ?? 0, table[i * width + j + 1] ?? 0);
    }
  }
  return table;
}

class HunkCollector {
  public readonly hunks: LineHunk[] = [];
  private open: { start: number; added: number; removed: string[] } | null = null;

  public remove(line: string, at: number): void {
    this.current(at).removed.push(line);
  }

  public add(at: number): void {
    this.current(at).added += 1;
  }

  public close(): void {
    if (this.open) {
      this.hunks.push(this.open);
      this.open = null;
    }
  }

  private current(at: number): { start: number; added: number; removed: string[] } {
    this.open ??= { start: at, added: 0, removed: [] };
    return this.open;
  }
}

/** Próximo passo na tabela: linha igual, entra do depois (verde) ou sai do antes (vermelho). */
function nextMove(a: readonly string[], b: readonly string[], table: Uint32Array, at: { i: number; j: number }): 'same' | 'add' | 'remove' {
  const { i, j } = at;
  const width = b.length + 1;
  if (i < a.length && j < b.length && a[i] === b[j]) {
    return 'same';
  }
  if (i >= a.length) {
    return 'add';
  }
  if (j >= b.length) {
    return 'remove';
  }
  return (table[i * width + j + 1] ?? 0) >= (table[(i + 1) * width + j] ?? 0) ? 'add' : 'remove';
}

/** Percorre a tabela: igual fecha o trecho; senão tira do antes ou põe do depois. */
function walk(a: readonly string[], b: readonly string[], offset: number, collector: HunkCollector): void {
  const table = lcsTable(a, b);
  const at = { i: 0, j: 0 };
  while (at.i < a.length || at.j < b.length) {
    const move = nextMove(a, b, table, at);
    if (move === 'same') {
      collector.close();
      at.i += 1;
      at.j += 1;
    } else if (move === 'add') {
      collector.add(offset + at.j);
      at.j += 1;
    } else {
      collector.remove(a[at.i] ?? '', offset + at.j);
      at.i += 1;
    }
  }
  collector.close();
}

/**
 * Trechos que mudaram entre o texto de antes (último commit) e o atual, para pintar no editor:
 * linhas novas em verde e, acima delas, as que saíram em vermelho.
 */
export function lineHunks(before: string, after: string): LineHunk[] {
  const b = after.split('\n');
  if (before.length === 0) {
    return after.length === 0 ? [] : [{ start: 0, added: b.length, removed: [] }];
  }
  const a = before.split('\n');
  const { prefix, suffix } = commonEdges(a, b);
  const middleA = a.slice(prefix, a.length - suffix);
  const middleB = b.slice(prefix, b.length - suffix);
  if (middleA.length === 0 && middleB.length === 0) {
    return [];
  }
  if (middleA.length * middleB.length > MAX_CELLS) {
    return [{ start: prefix, added: middleB.length, removed: middleA }];
  }
  const collector = new HunkCollector();
  walk(middleA, middleB, prefix, collector);
  return collector.hunks;
}
