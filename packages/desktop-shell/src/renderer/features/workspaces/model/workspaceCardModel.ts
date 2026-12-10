/** Quantos projetos o cartão mostra antes do "+N". */
export const VISIBLE_PROJECTS = 3;

export interface VisibleProjects<T> {
  readonly visible: ReadonlyArray<T>;
  /** Quantos ficaram escondidos atrás do "+N" (0 quando expandido ou quando cabem todos). */
  readonly hiddenCount: number;
}

/** Os 3 primeiros projetos; expandido, todos. */
export function visibleProjects<T>(projects: ReadonlyArray<T>, expanded: boolean): VisibleProjects<T> {
  if (expanded || projects.length <= VISIBLE_PROJECTS) {
    return { visible: projects, hiddenCount: 0 };
  }
  return { visible: projects.slice(0, VISIBLE_PROJECTS), hiddenCount: projects.length - VISIBLE_PROJECTS };
}

export function projectCountLabel(count: number): string {
  return count === 1 ? '1 projeto' : `${count} projetos`;
}

/** Caminho curto para a linha do projeto: só as duas últimas pastas (o completo vai no `title`). */
export function shortPath(fullPath: string): string {
  const parts = fullPath.split(/[\\/]+/).filter((part) => part.length > 0);
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : fullPath;
}
