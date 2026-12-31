import { baseSessionName } from '../../task-tabs';

/** O que se sabe de um processo pelo ambiente dele (só `TMUX`, `TMUX_PANE` e `BENTO_TAB_SESSION`). */
export interface ProcessMark {
  readonly pid: number;
  readonly startTime: number;
  readonly name: string;
  readonly tmux: { readonly socket: string; readonly serverPid: number; readonly pane: string } | null;
  readonly tabSession: string | null;
}

export interface TmuxPane {
  readonly pane: string;
  readonly session: string;
  readonly pid: number;
}

/** O tmux deste Bento agora; sem servidor, `serverPid` nulo e nenhum pane. */
export interface LiveTmux {
  readonly socket: string;
  readonly serverPid: number | null;
  readonly panes: ReadonlyArray<TmuxPane>;
}

export type ProcessOwner =
  | { readonly kind: 'tab'; readonly tabSession: string }
  | { readonly kind: 'closed' }
  | { readonly kind: 'unidentified' }
  | { readonly kind: 'foreign' };

/** Só é nosso o que veio do socket deste Bento; o resto (outro Bento, fora do tmux) nunca é listado. */
export function ownerOf(mark: ProcessMark, live: LiveTmux, openTabs: ReadonlySet<string>): ProcessOwner {
  if (mark.tmux?.socket !== live.socket) {
    return { kind: 'foreign' };
  }
  const tabSession = mark.tabSession ?? sessionOfPane(mark.tmux, live);
  if (!tabSession) {
    return { kind: 'unidentified' };
  }
  return openTabs.has(tabSession) ? { kind: 'tab', tabSession } : { kind: 'closed' };
}

/** Sessão antiga, sem a marca: o pane ainda vivo do mesmo servidor diz de que aba é. */
function sessionOfPane(tmux: NonNullable<ProcessMark['tmux']>, live: LiveTmux): string | null {
  if (tmux.serverPid !== live.serverPid) {
    return null;
  }
  const session = live.panes.find((pane) => pane.pane === tmux.pane)?.session;
  return session ? baseSessionName(session) : null;
}
