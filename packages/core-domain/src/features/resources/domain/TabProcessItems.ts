import { type LaunchInfo } from './RelaunchRecipe';
import { type LiveTmux, ownerOf, type ProcessMark, type ProcessOwner } from './TabProcessOwnership';

export interface ProcessSnapshot extends ProcessMark {
  readonly ppid: number;
  readonly rssBytes: number;
  /** Vazia quando o sistema não diz. */
  readonly cwd: string;
  /** Portas em que escuta. */
  readonly ports: ReadonlyArray<number>;
  /** Portas desta máquina em que está conectado. */
  readonly connectedTo: ReadonlyArray<number>;
  /** Shell que o Bash do Claude abriu: o que o separa dos MCPs, que ficam fora. */
  readonly bashToolShell: boolean;
  /** Chromium do bento-browser de alguma aba. */
  readonly bentoBrowser: boolean;
  readonly argv: ReadonlyArray<string>;
  readonly executable: string;
  /** `PORT` do ambiente. */
  readonly envPort: number | null;
}

export interface TabProcess {
  readonly pid: number;
  readonly startTime: number;
  readonly name: string;
  readonly folder: string;
  readonly memoryBytes: number;
  readonly ports: ReadonlyArray<number>;
  readonly detached: boolean;
  readonly usedBy: ReadonlyArray<string>;
  /** Ele e os filhos, para encerrar mesmo depois de o pai já ter saído. */
  readonly tree: ReadonlyArray<{ readonly pid: number; readonly startTime: number }>;
  /** Como subir outro igual; só existe no processo principal do Bento, nunca vai para a tela. */
  readonly launch: LaunchInfo;
}

/** Sessão de um servidor religado pelo painel: o que roda nela é solto, não preso à aba. */
export const RELAUNCH_SESSION_PREFIX = 'bentosrv_';

export interface TabProcessFindings {
  readonly byTab: ReadonlyMap<string, ReadonlyArray<TabProcess>>;
  readonly closed: ReadonlyArray<TabProcess>;
  readonly unidentified: ReadonlyArray<TabProcess>;
}

export interface FindContext {
  readonly live: LiveTmux;
  readonly openTabs: ReadonlySet<string>;
  /** O processo do Bento: ele, o que está acima e o que está abaixo nunca entram. */
  readonly selfPid: number;
}

const DETACHED_WITHOUT_PORT_BYTES = 100 * 1024 * 1024;

interface Table {
  readonly rows: ReadonlyArray<ProcessSnapshot>;
  readonly byPid: ReadonlyMap<number, ProcessSnapshot>;
  readonly children: ReadonlyMap<number, ReadonlyArray<ProcessSnapshot>>;
  readonly paneSessions: ReadonlyMap<number, string>;
  readonly excluded: ReadonlySet<number>;
  readonly context: FindContext;
}

interface Root {
  readonly process: ProcessSnapshot;
  readonly owner: ProcessOwner;
  readonly detached: boolean;
}

export function findTabProcesses(rows: ReadonlyArray<ProcessSnapshot>, context: FindContext): TabProcessFindings {
  const table = tableOf(rows, context);
  const roots = new Map<number, Root>();
  for (const row of rows) {
    const root = rootOf(row, table);
    if (root && !roots.has(root.process.pid)) {
      roots.set(root.process.pid, root);
    }
  }
  const byTab = new Map<string, TabProcess[]>();
  const closed: TabProcess[] = [];
  const unidentified: TabProcess[] = [];
  for (const root of roots.values()) {
    const item = itemOf(root, table);
    if (!item) {
      continue;
    }
    if (root.owner.kind === 'tab') {
      byTab.set(root.owner.tabSession, [...(byTab.get(root.owner.tabSession) ?? []), item]);
    } else {
      (root.owner.kind === 'closed' ? closed : unidentified).push(item);
    }
  }
  return { byTab, closed, unidentified };
}

function tableOf(rows: ReadonlyArray<ProcessSnapshot>, context: FindContext): Table {
  const byPid = new Map(rows.map((row) => [row.pid, row]));
  const children = new Map<number, ProcessSnapshot[]>();
  for (const row of rows) {
    children.set(row.ppid, [...(children.get(row.ppid) ?? []), row]);
  }
  const excluded = new Set<number>();
  const self = byPid.get(context.selfPid);
  for (const above of self ? chainOf(self, byPid) : []) {
    excluded.add(above.pid);
  }
  const own = [context.selfPid, ...rows.filter((row) => row.bentoBrowser).map((row) => row.pid)];
  for (let pid = own.pop(); pid !== undefined; pid = own.pop()) {
    excluded.add(pid);
    own.push(...(children.get(pid) ?? []).map((child) => child.pid));
  }
  const paneSessions = new Map(context.live.panes.map((pane) => [pane.pid, pane.session]));
  return { rows, byPid, children, paneSessions, excluded, context };
}

/** O processo e os que estão acima dele. */
function chainOf(row: ProcessSnapshot, byPid: ReadonlyMap<number, ProcessSnapshot>): ProcessSnapshot[] {
  const chain: ProcessSnapshot[] = [];
  for (let at: ProcessSnapshot | undefined = row; at && !chain.includes(at); at = byPid.get(at.ppid)) {
    chain.push(at);
  }
  return chain;
}

/** `tmux`, o `claude` e o shell do pane nunca são item nem alvo. */
function isNeverItem(row: ProcessSnapshot, table: Table): boolean {
  return table.excluded.has(row.pid) || table.paneSessions.has(row.pid) || row.name === 'claude' || row.name.startsWith('tmux');
}

/** De qual processo parte o item em que este está; nulo se não é item. */
function rootOf(row: ProcessSnapshot, table: Table): Root | null {
  const owner = ownerOf(row, table.context.live, table.context.openTabs);
  if (isNeverItem(row, table) || owner.kind === 'foreign') {
    return null;
  }
  const chain = chainOf(row, table.byPid);
  const paneAt = chain.findIndex((above) => table.paneSessions.has(above.pid));
  if (paneAt < 0) {
    return { process: highestDetached(chain, table), owner, detached: true };
  }
  const below = chain.slice(0, paneAt);
  const session = table.paneSessions.get(chain[paneAt]?.pid ?? 0) ?? '';
  if (session.startsWith(RELAUNCH_SESSION_PREFIX)) {
    return rootIn(below.at(-1), owner, true);
  }
  const underClaude = session.endsWith('_claude') || below.some((above) => above.name === 'claude');
  const process = underClaude ? [...below].reverse().find((above) => above.bashToolShell) : below.at(-1);
  return rootIn(process, owner, false);
}

function rootIn(process: ProcessSnapshot | undefined, owner: ProcessOwner, detached: boolean): Root | null {
  return process ? { process, owner, detached } : null;
}

/** Sobe enquanto a marca é a mesma: encerrar o pai evita que ele recrie o filho. */
function highestDetached(chain: ReadonlyArray<ProcessSnapshot>, table: Table): ProcessSnapshot {
  let highest = chain[0] as ProcessSnapshot;
  for (const above of chain.slice(1)) {
    if (isNeverItem(above, table) || !sameMark(above, highest)) {
      break;
    }
    highest = above;
  }
  return highest;
}

function sameMark(one: ProcessSnapshot, other: ProcessSnapshot): boolean {
  return (
    one.tabSession === other.tabSession &&
    one.tmux?.socket === other.tmux?.socket &&
    one.tmux?.serverPid === other.tmux?.serverPid &&
    one.tmux?.pane === other.tmux?.pane
  );
}

interface Subtree {
  readonly members: ReadonlyArray<ProcessSnapshot>;
  /** Outras abas com filho debaixo dele (daemon compartilhado, como o do pm2). */
  readonly others: ReadonlyArray<string>;
}

/** Filho marcado com outra aba aberta não é deste item: nem entra na árvore nem é encerrado com ela. */
function subtreeOf(root: ProcessSnapshot, owner: ProcessOwner, table: Table): Subtree {
  const own = owner.kind === 'tab' ? owner.tabSession : root.tabSession;
  const isOthers = (child: ProcessSnapshot) =>
    child.tabSession !== null && child.tabSession !== own && table.context.openTabs.has(child.tabSession);
  const members = [root];
  const others: string[] = [];
  for (let index = 0; index < members.length; index += 1) {
    const children = (table.children.get(members[index]?.pid ?? 0) ?? []).filter((child) => !table.excluded.has(child.pid));
    others.push(...children.filter(isOthers).map((child) => child.tabSession ?? ''));
    members.push(...children.filter((child) => !isOthers(child)));
  }
  return { members, others };
}

function itemOf({ process, owner, detached }: Root, table: Table): TabProcess | null {
  const { members, others } = subtreeOf(process, owner, table);
  const ports = [...new Set(members.flatMap((member) => member.ports))].sort((a, b) => a - b);
  const memoryBytes = members.reduce((total, member) => total + member.rssBytes, 0);
  if (ports.length === 0 && !(detached && memoryBytes > DETACHED_WITHOUT_PORT_BYTES)) {
    return null;
  }
  const main = members.find((member) => member.ports.length > 0) ?? process;
  const usedBy = [...new Set([...others, ...otherTabsUsing({ members, ports, folder: main.cwd, owner }, table)])].sort();
  const tree = members.map(({ pid, startTime }) => ({ pid, startTime }));
  const launch = launchOf(process.bashToolShell ? (members.find((member) => member.ppid === process.pid) ?? main) : process);
  return { pid: process.pid, startTime: process.startTime, name: main.name, folder: main.cwd, memoryBytes, ports, detached, usedBy, tree, launch };
}

function launchOf({ argv, executable, cwd, envPort }: ProcessSnapshot): LaunchInfo {
  return { argv, executable, folder: cwd, port: envPort };
}

interface Used {
  readonly members: ReadonlyArray<ProcessSnapshot>;
  readonly ports: ReadonlyArray<number>;
  readonly folder: string;
  readonly owner: ProcessOwner;
}

/** Outras abas abertas com processo ligado numa porta do item ou trabalhando na mesma pasta. */
function otherTabsUsing({ members, ports, folder, owner }: Used, table: Table): string[] {
  const users = new Set<string>();
  for (const row of table.rows) {
    const user = ownerOf(row, table.context.live, table.context.openTabs);
    const uses = (folder !== '' && row.cwd === folder) || row.connectedTo.some((port) => ports.includes(port));
    if (uses && user.kind === 'tab' && !members.includes(row) && !table.excluded.has(row.pid)) {
      users.add(user.tabSession);
    }
  }
  if (owner.kind === 'tab') {
    users.delete(owner.tabSession);
  }
  return [...users].sort();
}
