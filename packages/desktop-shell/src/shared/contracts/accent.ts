import { type WorkspaceColor } from '@bento/core-domain';

/** O tom 400 de cada cor do workspace, para a borda em foco e a linha da aba ativa (R58). */
const ACCENTS: Readonly<Record<WorkspaceColor, string>> = {
  violeta: '167,139,250',
  azul: '96,165,250',
  ciano: '34,211,238',
  verde: '52,211,153',
  ambar: '251,191,36',
  laranja: '251,146,60',
  rosa: '244,114,182',
  cinza: '161,161,170'
};

export const accentCss = (color: WorkspaceColor | null): string => `rgba(${ACCENTS[color ?? 'violeta']},0.7)`;
