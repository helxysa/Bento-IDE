export type PaletteCategory =
  | 'Contas'
  | 'Workspaces'
  | 'Projetos'
  | 'Navegação'
  | 'Ações';

export interface PaletteAction {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly category: PaletteCategory;
  readonly keywords: ReadonlyArray<string>;
  readonly shortcut?: string;
}

export interface ScoredPaletteAction {
  readonly action: PaletteAction;
  readonly score: number;
}
