/** Descendentes de `rootPids` (incluídos) a partir da saída de `ps -eo pid=,ppid=`. */
export function descendantsOf(psOutput: string, rootPids: ReadonlyArray<number>): number[] {
  const children = new Map<number, number[]>();
  for (const line of psOutput.split('\n')) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (pid && ppid) {
      children.set(ppid, [...(children.get(ppid) ?? []), pid]);
    }
  }
  const found: number[] = [];
  const queue = [...rootPids];
  while (queue.length > 0) {
    const current = queue.shift() as number;
    if (!found.includes(current)) {
      found.push(current);
      queue.push(...(children.get(current) ?? []));
    }
  }
  return found;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signal(pids: ReadonlyArray<number>, name: NodeJS.Signals): void {
  for (const pid of pids) {
    try {
      process.kill(pid, name);
    } catch {
      // ESRCH: o processo já saiu.
    }
  }
}

/**
 * Encerra os processos que sobraram (MCPs, filhos que ignoram SIGHUP): SIGTERM, espera `graceMs`
 * e SIGKILL no que ainda estiver vivo.
 */
export async function terminateProcesses(pids: ReadonlyArray<number>, graceMs = 1500): Promise<void> {
  const alive = pids.filter(isAlive);
  if (alive.length === 0) {
    return;
  }
  signal(alive, 'SIGTERM');
  const deadline = Date.now() + graceMs;
  while (Date.now() < deadline && alive.some(isAlive)) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  signal(alive.filter(isAlive), 'SIGKILL');
}
