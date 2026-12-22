/** Lista com `id` movido para a posição de `targetId` (ou deslocado `delta` casas). */
export function movedOrder(ids: ReadonlyArray<string>, id: string, target: { readonly targetId: string } | { readonly delta: number }): string[] {
  const from = ids.indexOf(id);
  const to = 'targetId' in target ? ids.indexOf(target.targetId) : from + target.delta;
  if (from === -1 || to < 0 || to >= ids.length || to === from) {
    return [...ids];
  }
  const next = ids.filter((item) => item !== id);
  next.splice(to, 0, id);
  return next;
}
