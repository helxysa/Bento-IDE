import { cleanTabTag, splitTaggedTitle } from '@bento/core-domain';

/** Tags cadastradas, iguais em todos os workspaces. A aba guarda a própria tag: apagar daqui não a tira. */
const KEY = 'bento.tabTags';
const DEFAULT_TAGS = ['feat', 'fix', 'improv'];
export const MAX_TAGS = 20;

export function tabTags(): ReadonlyArray<string> {
  try {
    const stored: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : DEFAULT_TAGS;
  } catch {
    return DEFAULT_TAGS;
  }
}

function save(tags: ReadonlyArray<string>): void {
  globalThis.localStorage?.setItem(KEY, JSON.stringify(tags));
}

/** Devolve a tag como ficou no catálogo (a repetida já existente); null se inválida ou lista cheia. */
export function addTabTag(raw: string): string | null {
  const tag = cleanTabTag(raw);
  const tags = tabTags();
  const existing = tags.find((item) => item.toLowerCase() === tag?.toLowerCase());
  if (existing || !tag || tags.length >= MAX_TAGS) {
    return existing ?? null;
  }
  save([...tags, tag]);
  return tag;
}

export function removeTabTag(tag: string): void {
  save(tabTags().filter((item) => item !== tag));
}

/** O que a pessoa digitou como nome: `feat: x` vira tag e título; sem título, a aba leva o nome padrão. */
export function namedTab(raw: string): { readonly tag?: string; readonly title?: string } {
  const split = splitTaggedTitle(raw.trim(), tabTags());
  return { ...(split.tag ? { tag: split.tag } : {}), ...(split.title ? { title: split.title } : {}) };
}

/** Marcar uma aba: o `feat:` escrito no nome sai junto. */
export function tagChange(title: string, tag: string | null): { readonly tag: string | null; readonly title?: string } {
  const split = splitTaggedTitle(title, tabTags());
  return tag && split.tag && split.title ? { tag, title: split.title } : { tag };
}
