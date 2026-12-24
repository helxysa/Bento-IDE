import {
  autoRestartable,
  commandsToSettle,
  LOST_STATUS,
  type RestorableCommand,
  SHUTDOWN_STATUS,
  wasRebooted
} from '../domain/RestorePolicy';
import { isCommandSessionOf } from '../domain/TabSessions';
import { type TaskTab } from '../domain/TaskTab';
import { type TaskTabRepository } from '../domain/TaskTabRepository';
import { type TerminalSessionGateway } from '../domain/TerminalSessionGateway';

/** Fotos das telas guardadas por aba (`SessionSnapshots`). */
export interface ScreenSnapshotSource {
  list(tabId: string): Promise<ReadonlyArray<{ readonly sessionName: string; readonly file: string }>>;
}

/** Histórico de comandos da aba: quem ficou rodando e a troca de status. */
export interface InterruptedCommandStore {
  list(tabId: string): Promise<ReadonlyArray<RestorableCommand>>;
  settle(tabId: string, entryIds: ReadonlyArray<string>, status: string): Promise<void>;
}

/** Roda um comando de novo num terminal de comando da aba, na pasta original. */
export interface CommandRerunner {
  rerun(tabId: string, command: RestorableCommand): Promise<boolean>;
}

export interface RestoreAfterRebootResult {
  readonly rebooted: boolean;
  readonly screens: number;
  readonly interrupted: number;
  readonly restarted: number;
}

export interface RestoreAfterRebootGateways {
  readonly terminal: TerminalSessionGateway;
  readonly snapshots: ScreenSnapshotSource;
  readonly commands: InterruptedCommandStore;
  readonly rerunner: CommandRerunner;
}

/**
 * Na abertura do app, uma vez, ao lado do `ReapOrphanSessionsUseCase`. Sem reinício, só fecha o
 * status de quem ficou "rodando" (o app fechou e perdeu o fim). Com reinício: as telas voltam pela
 * foto, os comandos interrompidos vão para "Interrompidos pelo desligamento" e só os marcados com
 * "Religar sozinho" (e aceitos por `canAutoRestart`) rodam de novo. Sessão que existe nunca é tocada.
 */
export class RestoreAfterRebootUseCase {
  public constructor(
    private readonly repository: TaskTabRepository,
    private readonly gateways: RestoreAfterRebootGateways
  ) {}

  public async execute(options: { readonly enabled: boolean }): Promise<RestoreAfterRebootResult> {
    const tabs = await this.repository.findAll();
    const sessions = await this.gateways.terminal.listSessions();
    const rebooted = wasRebooted(tabs.length, sessions);
    const result = { rebooted, screens: 0, interrupted: 0, restarted: 0 };
    for (const tab of tabs) {
      const interrupted = await this.settle(tab, rebooted);
      result.interrupted += interrupted.length;
      if (rebooted && options.enabled) {
        result.screens += await this.restoreScreens(tab, new Set(sessions));
        result.restarted += await this.restart(tab, interrupted);
      }
    }
    return result;
  }

  private async settle(tab: TaskTab, rebooted: boolean): Promise<RestorableCommand[]> {
    const interrupted = commandsToSettle(await this.gateways.commands.list(tab.id), rebooted);
    if (interrupted.length > 0) {
      await this.gateways.commands.settle(tab.id, interrupted.map((record) => record.id), rebooted ? SHUTDOWN_STATUS : LOST_STATUS);
    }
    return interrupted;
  }

  /** Terminal comum volta com a tela e um shell; terminal de comando, só com a tela (sem processo). */
  private async restoreScreens(tab: TaskTab, existing: ReadonlySet<string>): Promise<number> {
    let restored = 0;
    for (const snapshot of await this.gateways.snapshots.list(tab.id)) {
      const isCommand = isCommandSessionOf(tab.tmuxSessionName, snapshot.sessionName);
      if ((snapshot.sessionName !== tab.tmuxSessionName && !isCommand) || existing.has(snapshot.sessionName)) {
        continue;
      }
      await this.gateways.terminal.ensureSession({
        sessionName: snapshot.sessionName,
        workingDirectory: tab.workspaceDirectory,
        tabIndex: tab.index,
        portOffset: tab.portOffset,
        replayFile: snapshot.file,
        ...(isCommand ? { keepOutputOnExit: true } : {})
      });
      restored += 1;
    }
    return restored;
  }

  private async restart(tab: TaskTab, interrupted: ReadonlyArray<RestorableCommand>): Promise<number> {
    let restarted = 0;
    for (const command of autoRestartable(interrupted)) {
      restarted += (await this.gateways.rerunner.rerun(tab.id, command)) ? 1 : 0;
    }
    return restarted;
  }
}
