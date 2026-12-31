import { type AgentProbe, type AgentSessionProbe, claudeSessionName, type ClaudeSessionReader, type OpenClaudeSession, type SessionPaneState, type TabSessionStateGateway } from '@bento/core-domain';
import { type RunningProcess, type RunningProcesses } from '../../../shared/runningProcesses';
import { isProjectBrowser, passedDenial } from '../../claude-tools';
import { type SessionScreens } from '../../task-tabs';
import { type SessionInfo } from './sessionProtocol';
import { type SessionServiceClient } from './SessionServiceClient';

type Lister = Pick<SessionServiceClient, 'list'>;

/** Programas abertos por cada shell parado: um deles pode ter sido digitado pela pessoa. */
async function childrenOf(sessions: ReadonlyArray<SessionInfo>, processes: RunningProcesses): Promise<ReadonlyMap<number, ReadonlyArray<RunningProcess>>> {
  const children = new Map<number, RunningProcess[]>(sessions.flatMap(({ atShell, pid }) => (atShell && pid !== null ? [[pid, []]] : [])));
  if (children.size > 0) {
    for (const item of await processes.list()) {
      const parent = await item.parent();
      children.get(parent?.pid ?? -1)?.push(item);
    }
  }
  return children;
}

type Arguments = Pick<RunningProcess, 'args'>;

export const isClaude = ({ args }: Arguments): boolean => args.slice(0, 2).some((arg) => /(?:^|[\\/])claude(?:\.exe)?$|[\\/]claude-code[\\/]/i.test(arg));

/** Estado do Claude de cada aba pelo que o serviço sabe da sessão; nunca lê a tela. */
export class ServiceAgentProbe implements AgentSessionProbe {
  public constructor(
    private readonly client: Lister,
    private readonly processes: RunningProcesses
  ) {}

  public async probeAll(names: ReadonlyArray<string>): Promise<ReadonlyMap<string, AgentProbe>> {
    const wanted = new Map(names.map((name) => [claudeSessionName(name), name]));
    const sessions = (await this.client.list().catch(() => [])).filter((session) => wanted.has(session.name));
    const children = await childrenOf(sessions, this.processes);
    return new Map(
      sessions.map((session) => [
        wanted.get(session.name) ?? session.name,
        {
          sessionExists: true,
          // Depois que o Claude da aba sai, a pessoa ainda pode abrir outro no shell que sobrou.
          claudeRunning: session.alive && (!session.atShell || (children.get(session.pid ?? -1) ?? []).some(isClaude)),
          paneTitle: session.title,
          lastActivityEpochSec: session.lastActivityEpochSec
        }
      ])
    );
  }
}

/** O Claude abre um shell por comando. O PowerShell que ele deixa à espera do próximo (`-NoExit`) não é comando. */
export const isCommand = ({ args: [program = '', ...args] }: Arguments): boolean => /(?:^|[\\/])(?:bash|pwsh|powershell)(?:\.exe)?$/i.test(program) && !args.some((arg) => /^-NoExit$/i.test(arg));

/** Tudo o que o Claude abriu, em qualquer nível; do que `stopAt` reconhece, nem ele nem o que veio dele. */
async function openedBy(claude: RunningProcess, all: ReadonlyArray<RunningProcess>, stopAt: (item: RunningProcess) => boolean = () => false): Promise<RunningProcess[]> {
  const parents = await Promise.all(all.map(async (item) => [item, (await item.parent())?.pid] as const));
  const family = new Map([[claude.pid, claude]]);
  for (const pid of family.keys()) {
    parents.filter(([item, parent]) => parent === pid && !stopAt(item)).forEach(([item]) => family.set(item.pid, item));
  }
  return [...family.values()].filter((item) => item !== claude);
}

/** O Windows ocupado leva até 20 s para listar os programas: quem abre o painel não espera por isso. */
const SHOWN_LIMIT_MS = 3000;

/** Situação do Claude que o Bento abriu na aba. A tela fica em memória, nunca vai para log nem IPC (R18). */
export class ServiceClaudeSessionReader implements ClaudeSessionReader {
  public constructor(
    private readonly client: Pick<SessionServiceClient, 'list' | 'view'>,
    private readonly processes: RunningProcesses,
    /** Leitura que pode estar alguns segundos atrasada: a passada por todas as abas é a cada minuto. */
    private readonly shown: RunningProcesses
  ) {}

  public async read(tabSessionName: string): Promise<OpenClaudeSession | null> {
    const session = await this.find(tabSessionName);
    // Serviço de uma versão anterior não sabe responder: melhor não mexer no Claude dele.
    const view = session ? await this.client.view(session.name).catch(() => null) : null;
    if (!session || !view) {
      return null;
    }
    return { paneTitle: session.title, lastActivityEpochSec: session.lastActivityEpochSec, screen: view.screen, configDir: view.claudeConfigDir, ...(await this.browserOf(session)) };
  }

  /** Só para o aviso das Extensões: sem conseguir olhar, não há o que avisar. */
  private async browserOf({ pid }: SessionInfo): Promise<{ readonly projectBrowser: boolean; readonly denialPassed: boolean }> {
    const late = new Promise<RunningProcess[]>((resolve) => setTimeout(() => resolve([]), SHOWN_LIMIT_MS));
    const all = await Promise.race([this.shown.list(), late]);
    const claude = all.find((item) => item.pid === pid);
    const servers = claude ? await openedBy(claude, all, isCommand) : [];
    return { projectBrowser: servers.some(({ args }) => isProjectBrowser(args.join(' '))), denialPassed: passedDenial(claude?.args.join(' ') ?? '') };
  }

  public async isRunningCommand(tabSessionName: string): Promise<boolean> {
    const session = await this.find(tabSessionName);
    const all = await this.processes.list();
    const claude = all.find((item) => item.pid === session?.pid);
    if (!claude) {
      // Não deu para olhar: na dúvida, está ocupado.
      return true;
    }
    return (await openedBy(claude, all)).some(isCommand);
  }

  private async find(tabSessionName: string): Promise<SessionInfo | null> {
    const name = claudeSessionName(tabSessionName);
    return (await this.client.list()).find((item) => item.name === name && item.alive && !item.atShell) ?? null;
  }
}

/** Sessões abertas e se há um shell parado na frente (R76). Falha de leitura sobe: nunca vira "sem sessões". */
export class ServiceTabSessionStates implements TabSessionStateGateway {
  public constructor(
    private readonly client: Lister,
    private readonly processes: RunningProcesses
  ) {}

  public async readAll(): Promise<ReadonlyArray<SessionPaneState>> {
    const sessions = await this.client.list();
    const children = await childrenOf(sessions, this.processes);
    return sessions.map(({ name, alive, atShell, pid }) => ({ session: name, alive, shellInFront: atShell && children.get(pid ?? -1)?.length === 0 }));
  }
}

/** Telas pedidas ao serviço. */
export class ServiceSessionScreens implements SessionScreens {
  public constructor(
    private readonly client: Pick<SessionServiceClient, 'list' | 'screens'>,
    /** Faz a mesma pergunta num processo à parte e espera a resposta. */
    private readonly askSync: (request: { readonly op: 'list' } | { readonly op: 'screens'; readonly names: ReadonlyArray<string> }) => unknown
  ) {}

  public async read(choose: (names: ReadonlyArray<string>) => ReadonlyArray<string>): Promise<ReadonlyMap<string, string>> {
    const names = choose((await this.client.list()).map((session) => session.name));
    return new Map(names.length > 0 ? Object.entries(await this.client.screens(names)) : []);
  }

  public readSync(choose: (names: ReadonlyArray<string>) => ReadonlyArray<string>): ReadonlyMap<string, string> {
    const names = choose((this.askSync({ op: 'list' }) as ReadonlyArray<SessionInfo>).map((session) => session.name));
    return new Map(names.length > 0 ? Object.entries(this.askSync({ op: 'screens', names }) as Record<string, string>) : []);
  }
}
