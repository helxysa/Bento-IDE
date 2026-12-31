import { type ServerDto } from '@bento/core-domain';

/** Abaixo disso mais o painel, ele abre por cima em vez de espremer o editor. */
const ROOM_PX = 760;

/** `roomPx` é a área depois da lateral; `takenPx`, o que o chat ocupa dela. */
export function isNarrow(roomPx: number, takenPx: number, widthPx: number): boolean {
  return roomPx - takenPx < ROOM_PX + widthPx;
}

/** O que é digitado (sem Enter) no terminal da aba dona de um servidor que falhou. */
export function terminalCommand({ id, folder, reason }: Pick<ServerDto, 'id' | 'folder' | 'reason'>): string {
  if (reason?.startsWith('saiu')) {
    return `tmux capture-pane -p -S -200 -t '=bentosrv_${id}:'`;
  }
  return `cd '${folder.replace(/'/g, `'\\''`)}'`;
}
