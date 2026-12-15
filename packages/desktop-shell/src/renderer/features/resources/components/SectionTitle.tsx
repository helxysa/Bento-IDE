/** Título de cada parte da tela, com uma linha dizendo o que é aquilo. */
export function SectionTitle({ title, description }: { readonly title: string; readonly description: string }) {
  return (
    <div className="px-1 pt-2">
      <h3 className="text-[12px] font-medium text-zinc-100">{title}</h3>
      <p className="text-zinc-500">{description}</p>
    </div>
  );
}
