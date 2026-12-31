import { type TabProjectLocator, type TaskTab, type TaskTabRepository } from '../../task-tabs';
import { type LeftoverTickets } from '../domain/LeftoverTickets';
import { hasSecret, recipeId, recipeOf, type RecipeResult, type RelaunchRecipe } from '../domain/RelaunchRecipe';
import { type ServerStates } from '../domain/ServerStates';
import { type TabProcess, type TabProcessFindings } from '../domain/TabProcessItems';
import { type RecipeStore, type SeenServerStore } from '../domain/ServerPorts';
import { type TabProcessScanGateway } from './TabLeftoversUseCases';

export interface ServerDto {
  /** Estável entre `pid`s quando há receita. */
  readonly id: string;
  /** Nulo se desligado. */
  readonly pid: number | null;
  /** Pasta relativa ao projeto; a raiz leva o nome do projeto, e pasta desconhecida, o do programa. */
  readonly title: string;
  readonly folder: string;
  readonly name: string;
  readonly ports: ReadonlyArray<number>;
  readonly memoryBytes: number;
  readonly state: 'ligado' | 'desligado' | 'ligando' | 'falhou';
  readonly reason: string | null;
  /** Há como ligar de novo. */
  readonly canStart: boolean;
  /** A dona primeiro, depois as que usam. */
  readonly tabs: ReadonlyArray<{ readonly id: string; readonly title: string }>;
  /** De aba fechada ou sem dono identificado. */
  readonly orphan: boolean;
  readonly unseen: boolean;
}

export interface ServersDto {
  /** Falso: não deu para conferir. */
  readonly ok: boolean;
  readonly ticket: string;
  readonly projectName: string;
  readonly freeBytes: number;
  readonly readAt: string;
  readonly items: ReadonlyArray<ServerDto>;
}

export interface ServersRequest {
  readonly workspaceId: string;
  readonly projectId: string;
  /** Painel aberto: o que aparece passa a ser visto. */
  readonly open: boolean;
}

export interface ListServersDependencies {
  readonly tabs: TaskTabRepository;
  readonly scanner: TabProcessScanGateway;
  readonly projects: TabProjectLocator;
  readonly tickets: LeftoverTickets;
  readonly recipes: RecipeStore;
  readonly seen: SeenServerStore;
  readonly states: ServerStates;
  /** Valores de `segredos.env` da pasta. */
  readonly secretsOf: (directory: string) => Promise<ReadonlyArray<string>>;
  readonly freeBytes: () => number;
  readonly now: () => Date;
}

interface Owned {
  readonly item: TabProcess;
  /** Aba dona; nula em aba fechada ou sem dono. */
  readonly tab: TaskTab | null;
}

interface Context {
  readonly tabs: ReadonlyArray<TaskTab>;
  readonly request: ServersRequest;
  readonly root: string;
  readonly projectName: string;
  /** Por pasta: a do projeto e a de cada aba. */
  readonly secrets: ReadonlyMap<string, ReadonlyArray<string>>;
  readonly seen: ReadonlySet<string>;
}

const keyOf = (item: TabProcess) => `${item.pid}:${item.startTime}`;

const isInside = (folder: string, root: string) => root !== '' && (folder === root || folder.startsWith(`${root}/`));

/** Relativo à pasta da aba dona (worktree) ou à do projeto. */
function titleOf(folder: string, { root, projectName }: Context, tab: TaskTab | null | undefined): string {
  const base = tab && isInside(folder, tab.workspaceDirectory) ? tab.workspaceDirectory : root;
  if (folder === base) {
    return projectName;
  }
  return isInside(folder, base) ? folder.slice(base.length + 1) : folder;
}

function secretsFor(tab: TaskTab | null | undefined, { root, secrets }: Context): string[] {
  return [root, tab?.workspaceDirectory ?? root].flatMap((directory) => secrets.get(directory) ?? []);
}

function isProjects(tab: TaskTab | undefined, { request }: Context): boolean {
  return tab?.workspaceId === request.workspaceId && tab.projectId === request.projectId;
}

function tabsOf(sessions: ReadonlyArray<string>, { tabs }: Context): ServerDto['tabs'] {
  return sessions.flatMap((session) => {
    const tab = tabs.find((item) => item.tmuxSessionName === session);
    return tab ? [{ id: tab.id, title: tab.title.value }] : [];
  });
}

/** Do projeto aberto (por aba ou pasta); o que é de aba fechada ou sem dono vai para o fim. */
function ownedBy(found: TabProcessFindings, context: Context): Owned[] {
  const mine = [...found.byTab].flatMap(([session, items]) => {
    const tab = context.tabs.find((candidate) => candidate.tmuxSessionName === session);
    const shown = tab ? items.filter((item) => isProjects(tab, context) || isInside(item.folder, context.root)) : [];
    return shown.map((item) => ({ item, tab: tab ?? null }));
  });
  return [...mine, ...[...found.closed, ...found.unidentified].map((item) => ({ item, tab: null }))];
}

function recipeFor({ item, tab }: Owned, context: Context): RecipeResult {
  if (!tab) {
    return { reason: 'a aba dona já fechou' };
  }
  if (item.ports.length === 0) {
    return { reason: 'não escuta em nenhuma porta' };
  }
  return recipeOf(item.launch, { tabSession: tab.tmuxSessionName, ports: item.ports, name: item.name, secrets: secretsFor(tab, context) });
}

/** Sem a aba dona, com segredo, ou trocada por um servidor que está rodando agora. */
function isStale(recipe: RelaunchRecipe, running: ReadonlyArray<ServerDto>, context: Context): boolean {
  const tab = context.tabs.find((candidate) => candidate.tmuxSessionName === recipe.tabSession);
  if (!tab || hasSecret(recipe.argv, secretsFor(tab, context))) {
    return true;
  }
  return running.some((row) =>
    row.id === recipe.id ? !row.canStart : row.folder === recipe.folder && row.ports.some((port) => recipe.ports.includes(port))
  );
}

/** Servidores rodando e os que dá para ligar de novo, para o painel. */
export class ListServersUseCase {
  public constructor(private readonly deps: ListServersDependencies) {}

  public async execute(request: ServersRequest): Promise<ServersDto> {
    const tabs = await this.deps.tabs.findAll();
    const project = await this.deps.projects.locate(request.workspaceId, request.projectId);
    const found = await this.deps.scanner.scan(tabs.map((tab) => tab.tmuxSessionName));
    const base = { projectName: project?.name ?? '', freeBytes: this.deps.freeBytes(), readAt: this.deps.now().toISOString() };
    if (!found.ok || !project) {
      return { ...base, ok: false, ticket: '', items: [] };
    }
    const context: Context = {
      tabs,
      request,
      root: project.rootPath,
      projectName: project.name,
      secrets: await this.secretsIn([project.rootPath, ...tabs.map((tab) => tab.workspaceDirectory)]),
      seen: await this.deps.seen.seen()
    };
    const owned = ownedBy(found, context);
    const results = owned.map((entry) => ({ entry, result: recipeFor(entry, context) }));
    const live = results.map(({ entry, result }) => this.liveRow(entry, result, context));
    const saved = await this.deps.recipes.all();
    const stale = new Set(saved.filter((recipe) => isStale(recipe, live, context)).map((recipe) => recipe.id));
    for (const id of stale) {
      await this.deps.recipes.remove(id);
    }
    await this.deps.recipes.save(results.flatMap(({ result }) => ('recipe' in result ? [result.recipe] : [])));
    const running = new Set(live.map((row) => row.id));
    const off = this.offRows(saved.filter((recipe) => !stale.has(recipe.id) && !running.has(recipe.id)), context);
    if (request.open) {
      await this.deps.seen.mark(owned.map((entry) => keyOf(entry.item)));
    }
    const items = [...live.filter((row) => !row.orphan), ...off, ...live.filter((row) => row.orphan)];
    return { ...base, ok: true, ticket: this.deps.tickets.issue(owned.map((entry) => entry.item)), items };
  }

  private async secretsIn(directories: ReadonlyArray<string>): Promise<Map<string, ReadonlyArray<string>>> {
    const unique = [...new Set(directories)];
    return new Map(await Promise.all(unique.map(async (directory) => [directory, await this.deps.secretsOf(directory)] as const)));
  }

  private liveRow(owned: Owned, result: RecipeResult, context: Context): ServerDto {
    const { item, tab } = owned;
    // O mesmo id com ou sem receita: é por ele que a receita antiga é reconhecida.
    const id = item.ports.length > 0 ? recipeId(item.launch.folder, item.ports) : `pid-${item.pid}`;
    const state = this.deps.states.of(id);
    return {
      id,
      pid: item.pid,
      title: titleOf(item.folder, context, tab) || item.name,
      folder: item.folder,
      name: item.name,
      ports: item.ports,
      memoryBytes: item.memoryBytes,
      state: state?.state === 'ligando' ? 'ligando' : 'ligado',
      // Reiniciar que falhou deixa o motivo no servidor que continua de pé.
      reason: state?.reason ?? ('reason' in result ? result.reason : null),
      canStart: 'recipe' in result,
      tabs: tabsOf([...(tab ? [tab.tmuxSessionName] : []), ...item.usedBy], context),
      orphan: tab === null,
      unseen: tab === null && !context.seen.has(keyOf(item))
    };
  }

  private offRows(recipes: ReadonlyArray<RelaunchRecipe>, context: Context): ServerDto[] {
    const tabOf = (recipe: RelaunchRecipe) => context.tabs.find((tab) => tab.tmuxSessionName === recipe.tabSession);
    return recipes
      .filter((recipe) => isInside(recipe.folder, context.root) || isProjects(tabOf(recipe), context))
      .map((recipe) => {
        const state = this.deps.states.of(recipe.id);
        return {
          id: recipe.id,
          pid: null,
          title: titleOf(recipe.folder, context, tabOf(recipe)),
          folder: recipe.folder,
          name: recipe.name,
          ports: recipe.ports,
          memoryBytes: 0,
          state: state?.state ?? 'desligado',
          reason: state?.reason ?? null,
          canStart: true,
          tabs: tabsOf([recipe.tabSession], context),
          orphan: false,
          unseen: false
        };
      });
  }
}
