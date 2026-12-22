/** Cores da linha de um workspace (lista fechada; a tela mapeia cada uma para um tom do design system). */
export const WORKSPACE_COLORS = ['violeta', 'azul', 'ciano', 'verde', 'ambar', 'laranja', 'rosa', 'cinza'] as const;

export type WorkspaceColor = (typeof WORKSPACE_COLORS)[number];

export function isWorkspaceColor(value: unknown): value is WorkspaceColor {
  return typeof value === 'string' && (WORKSPACE_COLORS as ReadonlyArray<string>).includes(value);
}
