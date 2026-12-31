import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { dialog } from 'electron';
import {
  LeftoverTickets,
  ListServersUseCase,
  ListTabLeftoversUseCase,
  ReadProjectConsumptionUseCase,
  RELAUNCH_SESSION_PREFIX,
  ServerStates,
  StartServerUseCases,
  StopTabLeftoversUseCase,
  type LeftoverChoice,
  type RecipeStore,
  type TaskTabRepository,
  type TerminalSessionGateway,
  type WorkspaceRepository
} from '@bento/core-domain';
import { readSecrets } from '../features/browser-flows';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';
import {
  DockerCliResourcesAdapter,
  GitWorktreeInventoryAdapter,
  JsonFileRecipeStore,
  JsonFileSeenServerStore,
  ProcProcessStopAdapter,
  ProcTabMemoryAdapter,
  ProcTabProcessScanner,
  TabLeftoversIpcController,
  TmuxServerLauncher
} from '../features/resources';
import { type LruWebContentsViewPool, resolveDefaultTmuxSocketPath } from '../features/task-tabs';
import { resolveEnvOrConfigFile } from './bentoPaths';
import { viewMemoryOf } from './buildAgents';
import { workspaceProjectLocator } from './buildTabHandoff';

export interface RunningLeftoversDeps {
  readonly taskTabRepo: TaskTabRepository;
  readonly workspaceRepo: WorkspaceRepository;
  readonly terminalGateway: TerminalSessionGateway;
  readonly logger: BentoDiagnosticsLogger;
  readonly viewPool: Pick<LruWebContentsViewPool, 'tabIdForWebContents'>;
}

/**
 * Servidores que as abas deixaram rodando: a lista do aviso de fechar, o desligamento escolhido
 * (R90) e o painel da direita, que também liga de novo.
 */
export function buildRunningLeftovers(deps: RunningLeftoversDeps): {
  readonly ipc: TabLeftoversIpcController;
  readonly stopper: { stop(choice: LeftoverChoice): Promise<void> };
} {
  const browserRoot = resolveEnvOrConfigFile('BENTO_BROWSER_DIR', 'browser');
  const scanner = new ProcTabProcessScanner(resolveDefaultTmuxSocketPath(), browserRoot);
  const projects = workspaceProjectLocator(deps.workspaceRepo);
  const stopAdapter = new ProcProcessStopAdapter();
  const directory = resolveEnvOrConfigFile('BENTO_SERVERS_DIR', 'servers');
  const recipes = new JsonFileRecipeStore(path.join(directory, 'recipes.json'));
  const seen = new JsonFileSeenServerStore(path.join(directory, 'seen.json'));
  const states = new ServerStates();

  const tickets = new LeftoverTickets();
  const list = new ListTabLeftoversUseCase(deps.taskTabRepo, scanner, projects, tickets);
  const closing = new StopTabLeftoversUseCase(tickets, stopAdapter, (names) => reportFailed(deps.logger, names), seen);

  // O painel tem os próprios tickets: ler a cada 10 s não invalida o aviso de fechar.
  const panelTickets = new LeftoverTickets({ attached: true, kept: 2, reusable: true });
  const servers = new ListServersUseCase({
    tabs: deps.taskTabRepo,
    scanner,
    projects,
    tickets: panelTickets,
    recipes,
    seen,
    states,
    secretsOf: async (root) => Object.values(await readSecrets(root)),
    now: () => new Date()
  });
  const consumption = new ReadProjectConsumptionUseCase({
    tabs: deps.taskTabRepo,
    projects,
    scanner,
    memory: new ProcTabMemoryAdapter(resolveDefaultTmuxSocketPath(), browserRoot),
    views: viewMemoryOf(deps.viewPool),
    inventory: new GitWorktreeInventoryAdapter(),
    docker: new DockerCliResourcesAdapter(),
    directoryExists: async (folder) => (await fs.stat(folder).catch(() => null))?.isDirectory() ?? false,
    freeRamBytes: () => os.freemem(),
    ramBytes: () => os.totalmem()
  });
  const stop = new StopTabLeftoversUseCase(panelTickets, stopAdapter);
  const launch = new StartServerUseCases({
    recipes,
    launcher: launcherOf(deps),
    states,
    stop,
    wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    now: () => Date.now()
  });
  void removeForgottenServers(deps, recipes);
  const ipc = new TabLeftoversIpcController({ list, servers, consumption, stop, launch, recipes });
  return { ipc, stopper: { stop: async (choice) => void (await closing.execute(choice)) } };
}

function launcherOf(deps: RunningLeftoversDeps): TmuxServerLauncher {
  return new TmuxServerLauncher({
    terminal: deps.terminalGateway,
    socketPath: resolveDefaultTmuxSocketPath(),
    ownerOf: async (tabSession) => {
      const tab = (await deps.taskTabRepo.findAll()).find((item) => item.tmuxSessionName === tabSession);
      return { tabIndex: tab?.index ?? 0, portOffset: tab?.portOffset ?? 0 };
    }
  });
}

/** Na abertura: sessão de servidor religado sem receita não tem como aparecer nem ser religada. */
async function removeForgottenServers(deps: RunningLeftoversDeps, recipes: RecipeStore): Promise<void> {
  try {
    const known = new Set((await recipes.all()).map((recipe) => `${RELAUNCH_SESSION_PREFIX}${recipe.id}`));
    // Sem nenhuma receita pode ser o arquivo ilegível: não encerra nada às cegas.
    const sessions = known.size > 0 ? await deps.terminalGateway.listSessions() : [];
    for (const name of sessions.filter((session) => session.startsWith(RELAUNCH_SESSION_PREFIX) && !known.has(session))) {
      await deps.terminalGateway.killSession(name);
    }
  } catch (error: unknown) {
    deps.logger.error({ scope: 'resources', event: 'servers.cleanup_failed', message: 'Falha ao limpar sessões de servidor', error });
  }
}

function reportFailed(logger: BentoDiagnosticsLogger, names: ReadonlyArray<string>): void {
  const message = `Não deu para desligar: ${names.join(', ')}`;
  logger.error({ scope: 'resources', event: 'leftovers.stop_failed', message });
  void dialog.showMessageBox({ type: 'warning', message, detail: 'O processo continua rodando.' });
}
