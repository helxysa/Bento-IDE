import { dialog } from 'electron';
import {
  LeftoverTickets,
  ListTabLeftoversUseCase,
  StopTabLeftoversUseCase,
  type LeftoverChoice,
  type TaskTabRepository,
  type WorkspaceRepository
} from '@bento/core-domain';
import { type BentoDiagnosticsLogger } from '../features/diagnostics';
import { ProcProcessStopAdapter, ProcTabProcessScanner, TabLeftoversIpcController } from '../features/resources';
import { resolveDefaultTmuxSocketPath } from '../features/task-tabs';
import { resolveEnvOrConfigFile } from './bentoPaths';
import { workspaceProjectLocator } from './buildTabHandoff';

export interface RunningLeftoversDeps {
  readonly taskTabRepo: TaskTabRepository;
  readonly workspaceRepo: WorkspaceRepository;
  readonly logger: BentoDiagnosticsLogger;
}

/** Servidores que a aba deixou rodando: a lista do aviso de fechar e o desligamento escolhido (R90). */
export function buildRunningLeftovers(deps: RunningLeftoversDeps): {
  readonly ipc: TabLeftoversIpcController;
  readonly stopper: { stop(choice: LeftoverChoice): Promise<void> };
} {
  const tickets = new LeftoverTickets();
  const scanner = new ProcTabProcessScanner(resolveDefaultTmuxSocketPath(), resolveEnvOrConfigFile('BENTO_BROWSER_DIR', 'browser'));
  const list = new ListTabLeftoversUseCase(deps.taskTabRepo, scanner, workspaceProjectLocator(deps.workspaceRepo), tickets);
  const stop = new StopTabLeftoversUseCase(tickets, new ProcProcessStopAdapter(), (names) => reportFailed(deps.logger, names));
  return { ipc: new TabLeftoversIpcController(list), stopper: { stop: (choice) => stop.execute(choice) } };
}

function reportFailed(logger: BentoDiagnosticsLogger, names: ReadonlyArray<string>): void {
  const message = `Não deu para desligar: ${names.join(', ')}`;
  logger.error({ scope: 'resources', event: 'leftovers.stop_failed', message });
  void dialog.showMessageBox({ type: 'warning', message, detail: 'O processo continua rodando.' });
}
