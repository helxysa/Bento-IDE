/** Tag curta da aba (`feat`, `fix`...): fica fora do título e aparece antes dele como `[feat]`. */
export const MAX_TAB_TAG_LENGTH = 12;

export function cleanTabTag(raw: string): string | null {
  const tag = raw.replace(/[[\]:]/g, '').replace(/\s+/g, ' ').trim();
  return tag.length > 0 && tag.length <= MAX_TAB_TAG_LENGTH ? tag : null;
}

/** `feat: x` ou `[feat] x` com tag do catálogo vira tag + `x` (que pode ficar vazio). */
export function splitTaggedTitle(title: string, catalog: ReadonlyArray<string>): { readonly tag: string | null; readonly title: string } {
  const match = /^\s*(?:\[([^\]]+)\]|([^:[\]]+):)\s*(.*)$/.exec(title);
  const written = (match?.[1] ?? match?.[2])?.trim().toLowerCase();
  const tag = catalog.find((item) => item.toLowerCase() === written);
  return tag ? { tag, title: (match?.[3] ?? '').trim() } : { tag: null, title };
}

/** O nome como a pessoa o escrevia antes das tags: é dele que sai a branch da tarefa. */
export function taggedName(tag: string | undefined, title: string): string {
  return tag ? `${tag}: ${title}` : title;
}
