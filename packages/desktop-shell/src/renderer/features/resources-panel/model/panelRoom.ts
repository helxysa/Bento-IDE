import { type ServerDto } from '@bento/core-domain';

/** O painel tem as larguras da lateral. */
export const PANEL_PX = 224;
export const COLLAPSED_PX = 28;
/** Editor 480 + CLI 280 + 32 de folgas. */
const WORK_PX = 792;
const NARROW_WINDOW_PX = 1100;

export interface PanelRoom {
  readonly windowPx: number;
  /** Largura da lateral agora. */
  readonly leftPx: number;
  /** O que o chat ocupa. */
  readonly takenPx: number;
}

/** Sem caber ao lado, o painel abre por cima em vez de espremer o editor e o CLI. */
export function isNarrow({ windowPx, leftPx, takenPx }: PanelRoom): boolean {
  return windowPx < NARROW_WINDOW_PX || windowPx - leftPx - takenPx - PANEL_PX < WORK_PX;
}

/** Quanto a view do editor cede à direita. */
export const panelInset = (open: boolean, narrow: boolean): number => (open && !narrow ? PANEL_PX : COLLAPSED_PX);

/** O que é digitado (sem Enter) no terminal da aba dona de um servidor que falhou. */
export function terminalCommand({ id, folder, reason }: Pick<ServerDto, 'id' | 'folder' | 'reason'>): string {
  if (reason?.startsWith('saiu')) {
    return `tmux capture-pane -p -S -200 -t '=bentosrv_${id}:'`;
  }
  return `cd '${folder.replace(/'/g, `'\\''`)}'`;
}
