import { LoaderCircle } from 'lucide-react';

/** Lugar da aba nova enquanto o main cria a worktree e o tmux: o clique no "+" responde na hora. */
export function CreatingTabSegment() {
  return (
    <div
      role="status"
      data-testid="creating-tab"
      title="Criando a worktree e o terminal da aba"
      className="flex h-full shrink-0 items-center gap-2 border-r border-white/[0.08] pl-3 pr-3 text-[11px] font-medium text-zinc-500"
    >
      <LoaderCircle size={12} strokeWidth={1.6} className="animate-spin" />
      <span>Criando…</span>
    </div>
  );
}
