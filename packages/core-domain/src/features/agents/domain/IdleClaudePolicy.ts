import { type AgentProbe } from './AgentStatus';

/** Claude parado por mais que isso numa aba hibernada é encerrado (e retomado com `--continue`). */
export const IDLE_CLAUDE_LIMIT_SEC = 2 * 60 * 60;

/** Título do pane começando com spinner braille = o Claude está trabalhando. */
const WORKING_TITLE = /^[⠀-⣿]/u;

export interface IdleCandidate {
  readonly tabSessionName: string;
  readonly tabStatus: 'active' | 'background' | 'hibernated';
  readonly probe: AgentProbe;
}

/** Só Claude de aba hibernada, rodando, sem spinner de trabalho e parado há mais do limite. */
export function claudeSessionsToHibernate(candidates: ReadonlyArray<IdleCandidate>, nowSec: number): string[] {
  return candidates
    .filter(
      ({ tabStatus, probe }) =>
        tabStatus === 'hibernated' &&
        probe.claudeRunning &&
        !WORKING_TITLE.test(probe.paneTitle) &&
        probe.lastActivityEpochSec > 0 &&
        nowSec - probe.lastActivityEpochSec >= IDLE_CLAUDE_LIMIT_SEC
    )
    .map(({ tabSessionName }) => tabSessionName);
}
