/** Seguro: dá para apagar sem perder nada em uso. Confira: pode ter algo que você quer. Em uso: só informativo. */
export type ReclaimTag = 'safe' | 'check' | 'in-use';

/** O que a ação apaga, na ordem: containers parados, volumes, imagens sem container, cache de build; ou a worktree. */
export type ReclaimAction =
  | {
      readonly kind: 'remove-docker';
      readonly containers: ReadonlyArray<string>;
      readonly volumes: ReadonlyArray<string>;
      readonly images: ReadonlyArray<string>;
      readonly buildCache: boolean;
    }
  | { readonly kind: 'worktree'; readonly directory: string };

export interface ReclaimItem {
  /** Estável entre leituras: o main só executa o item que ele mesmo propõe de novo, na hora (alvo conferido). */
  readonly id: string;
  /** Do projeto da aba ou da limpeza geral do Docker (fora do projeto). */
  readonly scope: 'project' | 'machine';
  readonly tag: ReclaimTag;
  readonly title: string;
  readonly detail: string | null;
  readonly sizeBytes: number | null;
  /** null: só informativo (ou falta desligar algo antes, dito no detalhe). */
  readonly action: ReclaimAction | null;
}

/** Pasta do inventário com o que importa para liberar: aba aberta, alterações e disco. */
export interface ReclaimWorktree {
  readonly directory: string;
  readonly label: string;
  readonly isRoot: boolean;
  readonly tabTitles: ReadonlyArray<string>;
  readonly dirty: boolean;
  readonly diskBytes: number | null;
}

export function dockerAction(parts: { containers?: ReadonlyArray<string>; volumes?: ReadonlyArray<string>; images?: ReadonlyArray<string>; buildCache?: boolean }): ReclaimAction {
  return { kind: 'remove-docker', containers: parts.containers ?? [], volumes: parts.volumes ?? [], images: parts.images ?? [], buildCache: parts.buildCache ?? false };
}

export function sumSizes(values: ReadonlyArray<number | null | undefined>): number | null {
  const known = values.filter((value): value is number => typeof value === 'number');
  return known.length === 0 ? null : known.reduce((total, value) => total + value, 0);
}
