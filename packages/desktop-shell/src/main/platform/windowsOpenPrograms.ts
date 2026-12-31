import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { type ProcessStopGateway } from '@bento/core-domain';
import { type OpenPrograms } from '../shared/openPrograms';
import { windowsProcessRows } from './processMemory';
import { splitCommandLine } from './runningProcesses';
import { type Env, windowsSystemProgram } from './windowsFolders';
import { LIST_LIMITS, listWindowsProcesses } from './windowsProcesses';
import { endPrograms, familyIn, isAlive } from './windowsSessionProcesses';

const execFileAsync = promisify(execFile);

interface PortTable {
  readonly listening: ReadonlyMap<number, ReadonlyArray<number>>;
  readonly connected: ReadonlyMap<number, ReadonlyArray<number>>;
}

const CONNECTION = /^\s*TCP\s+\S+:(\d+)\s+(\S+):(\d+)\s.*\s(\d+)\s*$/;

/** Saída de `netstat -ano`. O nome do estado muda com o idioma: quem escuta é quem tem a porta 0 do outro lado. */
export function parseNetstat(output: string): PortTable {
  const [listening, connected] = [new Map<number, number[]>(), new Map<number, number[]>()];
  for (const line of output.split('\n')) {
    const [, local, remote, remotePort, pid] = CONNECTION.exec(line) ?? [];
    if (remotePort === '0') {
      listening.set(Number(pid), [...(listening.get(Number(pid)) ?? []), Number(local)]);
    } else if (remote === '127.0.0.1' || remote === '[::1]') {
      connected.set(Number(pid), [...(connected.get(Number(pid)) ?? []), Number(remotePort)]);
    }
  }
  return { listening, connected };
}

/** Programas abertos no Windows, com as portas, e o desligamento do que foi mostrado à pessoa (R90). */
export function createWindowsOpenPrograms(env: Env): OpenPrograms & ProcessStopGateway {
  return {
    list: async () => {
      const [processes, netstat] = await Promise.all([listWindowsProcesses(env), execFileAsync(windowsSystemProgram(env, 'NETSTAT.EXE'), ['-ano'], { ...LIST_LIMITS, windowsHide: true })]);
      const { listening, connected } = parseNetstat(netstat.stdout);
      const rows = windowsProcessRows(processes);
      return processes.map(({ ProcessId, CommandLine, ExecutablePath, WorkingSetSize, Created }, index) => ({
        pid: ProcessId,
        ppid: rows[index]?.ppid ?? 0,
        startTime: Created ?? 0,
        rssBytes: WorkingSetSize,
        executable: ExecutablePath ?? '',
        args: splitCommandLine(CommandLine ?? ''),
        ports: listening.get(ProcessId) ?? [],
        connectedTo: connected.get(ProcessId) ?? []
      }));
    },
    stop: async (shown) => {
      const now = await listWindowsProcesses(env);
      const same = shown.filter(({ pid, startTime }) => now.some((item) => item.ProcessId === pid && (item.Created ?? 0) === startTime));
      await endPrograms(familyIn(now, same.map(({ pid }) => pid)));
      return [...new Set(same.filter(({ pid }) => isAlive(pid)).map(({ name }) => name))];
    }
  };
}
