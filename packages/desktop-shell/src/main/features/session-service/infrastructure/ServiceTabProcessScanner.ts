import path from 'node:path';
import { baseSessionName, findTabProcesses, type LiveTmux, type ProcessSnapshot, type TabProcessScanGateway } from '@bento/core-domain';
import { type OpenProgram, type OpenPrograms } from '../../../shared/openPrograms';
import { isClaude, isCommand } from './serviceSessionReaders';
import { type SessionServiceClient } from './SessionServiceClient';

/** No lugar do endereço do tmux: marca o que desce de uma sessão do serviço. */
const SERVICE = { socket: 'serviço', serverPid: 0 };

/** Sessão de que cada programa desce. */
function sessionsOf(programs: ReadonlyArray<OpenProgram>, panes: LiveTmux['panes']): ReadonlyMap<number, string> {
  const sessions = new Map(panes.map(({ pid, session }) => [pid, session]));
  for (const [parent, session] of sessions) {
    programs.filter(({ pid, ppid }) => ppid === parent && !sessions.has(pid)).forEach(({ pid }) => sessions.set(pid, session));
  }
  return sessions;
}

/**
 * O que cada aba deixou rodando, pelas sessões do serviço. O Windows não diz a pasta nem o ambiente de
 * outro programa sem ler a memória dele: a pasta fica vazia, e por isso não há como ligar de novo (R92).
 * shortcut: programa que se soltou do terminal (quem o abriu já saiu) não aparece, usar um job por sessão se fizer falta.
 */
export class ServiceTabProcessScanner implements TabProcessScanGateway {
  public constructor(
    private readonly client: Pick<SessionServiceClient, 'list'>,
    private readonly programs: OpenPrograms,
    private readonly selfPid: number = process.pid
  ) {}

  public async scan(openTabSessions: ReadonlyArray<string>): ReturnType<TabProcessScanGateway['scan']> {
    try {
      const [sessions, programs] = await Promise.all([this.client.list(), this.programs.list()]);
      const panes = sessions.flatMap(({ name, alive, pid }) => (alive && pid !== null ? [{ pane: name, session: name, pid }] : []));
      const owners = sessionsOf(programs, panes);
      const roots = new Set(panes.map(({ pid }) => pid));
      // O serviço é filho do Bento que o abriu: sem cortar ali, tudo o que as abas abriram seria do próprio Bento.
      const rows = programs.map((program) => snapshotOf(roots.has(program.pid) ? { ...program, ppid: 0 } : program, owners.get(program.pid)));
      return { ok: true, ...findTabProcesses(rows, { live: { ...SERVICE, panes }, openTabs: new Set(openTabSessions), selfPid: this.selfPid }) };
    } catch {
      return { ok: false, byTab: new Map(), closed: [], unidentified: [] };
    }
  }
}

function snapshotOf({ args, ...program }: OpenProgram, session: string | undefined): ProcessSnapshot {
  return {
    ...program,
    name: isClaude({ args }) ? 'claude' : path.win32.basename(program.executable).replace(/\.exe$/i, ''),
    argv: args,
    cwd: '',
    envPort: null,
    tmux: session === undefined ? null : { ...SERVICE, pane: session },
    tabSession: session === undefined ? null : baseSessionName(session),
    bashToolShell: isCommand({ args }),
    // O navegador do Bento é filho dele ou do MCP do Claude: nunca chega a ser item.
    bentoBrowser: false
  };
}
