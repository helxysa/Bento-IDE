/**
 * Segmento da barra de abas (abas, "+" e botões Terminal, Navegador, Agentes...): ocupa a altura
 * toda da barra, cantos retos e linha fina entre vizinhos. A altura inteira é a área de clique.
 */
export const BAR_SEGMENT =
  'relative inline-flex h-full shrink-0 items-center gap-1.5 border-l border-white/[0.08] px-3 text-[11px] font-medium';

/** Marca de aberto/ativo: linha de 2px no topo do segmento, na cor do estado. */
const TOP_LINE = "before:absolute before:inset-x-0 before:top-0 before:h-[2px] before:content-['']";

export type BarSegmentTone = 'idle' | 'active' | 'success' | 'warning' | 'danger';

export const BAR_SEGMENT_TONES: Readonly<Record<BarSegmentTone, string>> = {
  idle: 'cursor-pointer text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100',
  active: `cursor-pointer bg-white/[0.07] text-zinc-100 hover:bg-white/[0.09] ${TOP_LINE} before:bg-[var(--bento-accent,rgba(167,139,250,0.7))]`,
  success: `cursor-pointer bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15 ${TOP_LINE} before:bg-emerald-300/70`,
  warning: `cursor-pointer bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 ${TOP_LINE} before:bg-amber-300/70`,
  danger: `cursor-pointer bg-rose-500/10 text-rose-300 hover:bg-rose-500/15 ${TOP_LINE} before:bg-rose-300/70`
};
