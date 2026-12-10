/**
 * Alvo de clique de pelo menos ~32 px sem aumentar o visual: uma área transparente em volta do
 * botão (pseudo-elemento). O botão precisa ter espaço livre em volta (gap-2 entre vizinhos) para
 * as áreas não se sobreporem.
 */
/** Botão de ícone `h-6 w-6` (24 px) → 32 x 32. */
export const HIT_AREA_ICON = "relative before:absolute before:-inset-1 before:content-['']";
/** Botão `h-5` (20 px) → 32 de altura. */
export const HIT_AREA_SMALL = "relative before:absolute before:-inset-1.5 before:content-['']";
/** Gutter `h-4 w-4` numa linha de diff de 20 px: 32 de largura, sem invadir a linha vizinha. */
export const HIT_AREA_GUTTER = "relative before:absolute before:-inset-x-2 before:-inset-y-0.5 before:content-['']";
/** Foco por teclado visível, na cor de destaque do system design. */
export const FOCUS_RING = 'focus-visible:outline focus-visible:outline-1 focus-visible:outline-violet-300/70';
