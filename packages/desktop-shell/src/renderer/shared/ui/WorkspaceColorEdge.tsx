import { WORKSPACE_COLORS, type WorkspaceColor } from '@bento/core-domain';

/** Tons do design system para a linha de cor do workspace (400 com transparência: discretos no fundo escuro). */
export const WORKSPACE_COLOR_TONES: Readonly<Record<WorkspaceColor, { readonly line: string; readonly tint: string; readonly label: string }>> = {
  violeta: { line: 'bg-violet-400/70', tint: 'bg-violet-400/[0.12]', label: 'Violeta' },
  azul: { line: 'bg-blue-400/70', tint: 'bg-blue-400/[0.12]', label: 'Azul' },
  ciano: { line: 'bg-cyan-400/70', tint: 'bg-cyan-400/[0.12]', label: 'Ciano' },
  verde: { line: 'bg-emerald-400/70', tint: 'bg-emerald-400/[0.12]', label: 'Verde' },
  ambar: { line: 'bg-amber-400/70', tint: 'bg-amber-400/[0.12]', label: 'Âmbar' },
  laranja: { line: 'bg-orange-400/70', tint: 'bg-orange-400/[0.12]', label: 'Laranja' },
  rosa: { line: 'bg-pink-400/70', tint: 'bg-pink-400/[0.12]', label: 'Rosa' },
  cinza: { line: 'bg-zinc-400/70', tint: 'bg-zinc-400/[0.12]', label: 'Cinza' }
};

export const WORKSPACE_COLOR_CHOICES = WORKSPACE_COLORS;

/** Tons da cor do workspace; `null` sem cor (ou com cor desconhecida). */
export function workspaceTone(color: string | null | undefined) {
  return color && color in WORKSPACE_COLOR_TONES ? WORKSPACE_COLOR_TONES[color as WorkspaceColor] : null;
}

/** Linha fina (2 px) na borda do bloco pai, que precisa ser `relative`. Sem cor, nada. */
export function WorkspaceColorEdge({ color, side }: { readonly color: string | null | undefined; readonly side: 'left' | 'top' }) {
  const tone = workspaceTone(color);
  if (!tone) {
    return null;
  }
  const position = side === 'left' ? 'inset-y-0 left-0 w-[2px] rounded-l-md' : 'inset-x-0 top-0 h-[2px]';
  return <span aria-hidden="true" data-testid="workspace-color-edge" className={`pointer-events-none absolute ${position} ${tone.line}`} />;
}
