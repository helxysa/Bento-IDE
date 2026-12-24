import os from 'node:os';
import {
  DEFAULT_MAX_ACTIVE_VIEWS,
  PreloadTabViewUseCase,
  type TaskTabRepository,
  type TerminalSessionGateway,
  viewLimitForAvailableMemory
} from '@bento/core-domain';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';
import {
  type LruWebContentsViewPool,
  TabViewPreloadIpcController,
  TheiaBackendProcessManager
} from '../features/task-tabs';
import { type BentoPaths, resolveEnvOrConfigFile, resolveTheiaAppDir } from './bentoPaths';

/** Backend do Theia com porta preferida gravada na config (mesma origem = cache do `bundle.js` e layout). */
export function theiaBackendOf(paths: BentoPaths, tmuxSocketPath: string): TheiaBackendProcessManager {
  return new TheiaBackendProcessManager(resolveTheiaAppDir(), {
    tabsFilePath: paths.tabsPath,
    tmuxSocketPath,
    claudeAccountsPath: paths.claudeAccountsPath,
    portFile: resolveEnvOrConfigFile('BENTO_THEIA_PORT_PATH', 'theia-port.json')
  });
}

/**
 * O Theia sobe junto com o app, sem esperar: o frontend fica bem mais lento quando abre logo depois
 * do backend (Theia #9868). Falha só vai para o log: a primeira aba tenta de novo.
 */
export function startTheiaEarly(theiaBackend: TheiaBackendProcessManager, logger: BentoDiagnosticsLogger): void {
  const started = Date.now();
  theiaBackend
    .ensureStarted()
    .then(() => {
      logger.timing('theia.backend_early', Date.now() - started);
      if (theiaBackend.portChoice?.source === 'new') {
        logger.warn({ scope: 'task-tabs', event: 'theia.port_new', message: 'Porta do Theia nova (a gravada estava ocupada ou não existia): o cache do editor recomeça.' });
      }
    })
    .catch((error: unknown) => {
      logger.error({ scope: 'task-tabs', event: 'theia.early_start_failed', message: 'Falha ao subir o Theia na abertura', error });
    });
}

export interface ViewPreloadDeps {
  readonly taskTabRepo: TaskTabRepository;
  readonly terminalGateway: TerminalSessionGateway;
  readonly theiaBackend: TheiaBackendProcessManager;
  readonly viewPool: LruWebContentsViewPool;
  readonly logger: BentoDiagnosticsLogger;
}

/** Pré-carga da view antes do clique; nunca com memória apertada (abaixo do degrau cheio do LRU). */
export function buildViewPreload(deps: ViewPreloadDeps): TabViewPreloadIpcController {
  return new TabViewPreloadIpcController({
    preloadTabView: new PreloadTabViewUseCase(deps.taskTabRepo, deps.terminalGateway),
    theiaBackend: deps.theiaBackend,
    viewPool: deps.viewPool,
    memoryAllowsPreload: () => viewLimitForAvailableMemory(os.freemem()) === DEFAULT_MAX_ACTIVE_VIEWS,
    logger: deps.logger
  });
}
