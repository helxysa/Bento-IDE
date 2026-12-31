/** `[feat]` antes do nome: sem cor, só um tom mais forte que o do nome. Nunca encolhe. */
export function TabTagLabel({ tag }: { readonly tag: string | undefined }) {
  return tag ? <span data-testid="tab-tag" className="shrink-0 font-medium text-zinc-100">[{tag}]</span> : null;
}
