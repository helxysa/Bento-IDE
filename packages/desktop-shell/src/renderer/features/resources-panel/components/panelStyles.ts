import { FOCUS_RING, HIT_AREA_ICON } from '../../../shared/ui';

const FLAT = 'flex shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-100';

/** Controle dentro de uma linha: altura da linha, sem área que passe para o vizinho. */
export const ROW_BUTTON = `${FLAT} h-8 w-6 ${FOCUS_RING}`;
/** Abrir e encolher o painel, como na lateral. */
export const TOGGLE_BUTTON = `${HIT_AREA_ICON} ${FLAT} h-6 w-6 ${FOCUS_RING}`;
