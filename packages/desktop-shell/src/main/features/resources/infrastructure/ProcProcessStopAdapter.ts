import { type ProcessStopGateway, type StoppableProcess } from '@bento/core-domain';
import { descendantsOf, terminateProcesses } from '../../../shared/processTree';
import { ProcEnviron, type ProcStat, readProcStats, readStat } from './procReader';

const EXIT_WAIT_MS = 1000;

/** Ainda é o mesmo processo: o `pid` de quem saiu pode já ser de outro. */
async function stillThere({ pid, startTime }: StoppableProcess): Promise<boolean> {
  return (await readStat(pid))?.startTime === startTime;
}

/** Zumbi já saiu: falta só o pai recolher. */
async function stillRunning(process: StoppableProcess): Promise<boolean> {
  return (await stillThere(process)) && (await readStat(process.pid))?.state !== 'Z';
}

/** Espera o SIGKILL fazer efeito antes de dizer que não saiu. */
async function survivorsOf(processes: ReadonlyArray<StoppableProcess>): Promise<StoppableProcess[]> {
  const deadline = Date.now() + EXIT_WAIT_MS;
  for (;;) {
    const running = await Promise.all(processes.map(stillRunning));
    const left = processes.filter((_, index) => running[index]);
    if (left.length === 0 || Date.now() > deadline) {
      return left;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

export class ProcProcessStopAdapter implements ProcessStopGateway {
  private readonly environ = new ProcEnviron();

  public async stop(processes: ReadonlyArray<StoppableProcess>): Promise<ReadonlyArray<string>> {
    const checked = await Promise.all(processes.map(async (process) => ((await stillThere(process)) ? process : null)));
    const alive = checked.filter((process): process is StoppableProcess => process !== null);
    await terminateProcesses(await this.withNewChildren(alive));
    return [...new Set((await survivorsOf(alive)).map((process) => process.name))];
  }

  /** Os mostrados e os filhos criados depois, menos os que carregam a marca de outra aba. */
  private async withNewChildren(shown: ReadonlyArray<StoppableProcess>): Promise<number[]> {
    const stats = await readProcStats();
    const byPid = new Map(stats.map((stat) => [stat.pid, stat]));
    const table = stats.map((stat) => `${stat.pid} ${stat.ppid}`).join('\n');
    const tabOf = async (pid: number) => (await this.environ.of(byPid.get(pid) as ProcStat)).tabSession;
    const listed = shown.map((process) => process.pid).filter((pid) => byPid.has(pid));
    const marks = new Set(await Promise.all(listed.map(tabOf)));
    const found = descendantsOf(table, listed).filter((pid) => byPid.has(pid));
    const kept = await Promise.all(found.map(async (pid) => listed.includes(pid) || [null, ...marks].includes(await tabOf(pid))));
    return found.filter((_, index) => kept[index]);
  }
}
