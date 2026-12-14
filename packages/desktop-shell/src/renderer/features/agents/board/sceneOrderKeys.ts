const DIGITS = /^[0-9A-Za-z]+$/;

/** Tamanho da parte inteira da chave (`a0` = 2, `b00` = 3, `Zz` = 2), como no `fractional-indexing`. */
function integerLength(head: string): number | null {
  if (head >= 'a' && head <= 'z') {
    return head.charCodeAt(0) - 'a'.charCodeAt(0) + 2;
  }
  if (head >= 'A' && head <= 'Z') {
    return 'Z'.charCodeAt(0) - head.charCodeAt(0) + 2;
  }
  return null;
}

/** Chave de ordem que o Excalidraw aceita: parte inteira completa e fração sem `0` no fim (`a010` não). */
export function isValidOrderKey(key: string): boolean {
  const length = integerLength(key.charAt(0));
  if (length === null || key.length < length || !DIGITS.test(key.slice(1))) {
    return false;
  }
  return !key.slice(length).endsWith('0');
}

function hasValidOrder(keys: ReadonlyArray<unknown>): boolean {
  return keys.every(
    (key, at) => typeof key === 'string' && isValidOrderKey(key) && (at === 0 || String(keys[at - 1]) < key)
  );
}

/**
 * Cena gravada fora do Excalidraw (ex.: escrita à mão) pode trazer índice inválido; ao pôr um cartão,
 * o Excalidraw quebraria a janela inteira. Sem os índices, ele os recria na ordem atual dos elementos.
 */
export function withValidOrderKeys(scene: string): string {
  const parsed = JSON.parse(scene) as { elements?: unknown };
  if (!Array.isArray(parsed.elements)) {
    return scene;
  }
  const elements = parsed.elements as Array<Record<string, unknown>>;
  const keys = elements.filter((element) => 'index' in element).map((element) => element.index);
  if (keys.length === 0 || hasValidOrder(keys)) {
    return scene;
  }
  const cleaned = elements.map(({ index: _index, ...rest }) => rest);
  return JSON.stringify({ ...parsed, elements: cleaned });
}
