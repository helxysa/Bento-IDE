import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const SHELLS = new Set(['bash', 'zsh', 'sh', 'dash']);

/**
 * Onde o Claude Code grava, ao vivo, a saída de cada comando: `<tmp>/claude-<uid>/<projeto>/<sessão>/tasks/<id>.output`.
 * Só leitura: o Bento nunca escreve, move nem apaga nada ali.
 */
export class ClaudeTaskOutputs {
  private readonly dirs = new Map<string, string>();

  public constructor(
    private readonly tmpRoots: () => ReadonlyArray<string> = defaultTmpRoots,
    private readonly procDir: string = '/proc'
  ) {}

  /** Pasta `tasks` da sessão do Claude; null enquanto ela não existe. */
  public async tasksDir(sessionId: string): Promise<string | null> {
    const cached = this.dirs.get(sessionId);
    if (cached) {
      return cached;
    }
    for (const root of new Set(this.tmpRoots())) {
      const projects = await fs.readdir(root).catch(() => []);
      for (const project of projects) {
        const candidate = path.join(root, project, sessionId, 'tasks');
        if ((await fs.stat(candidate).catch(() => null))?.isDirectory()) {
          this.dirs.set(sessionId, candidate);
          return candidate;
        }
      }
    }
    return null;
  }

  /** Arquivos de saída (comuns, não links) criados a partir de `sinceMs`, fora dos já usados. */
  public async newOutputs(dir: string, sinceMs: number, taken: ReadonlySet<string>): Promise<string[]> {
    const names = (await fs.readdir(dir).catch(() => [])).filter((name) => name.endsWith('.output'));
    const found: Array<{ file: string; born: number }> = [];
    for (const name of names) {
      const file = path.join(dir, name);
      const info = taken.has(file) ? null : await fs.lstat(file).catch(() => null);
      const born = info ? info.birthtimeMs || info.mtimeMs : 0;
      if (info?.isFile() && born >= sinceMs) {
        found.push({ file, born });
      }
    }
    return found.sort((a, b) => a.born - b.born).map((entry) => entry.file);
  }

  /** Linha de comando do shell que escreve em `file` (só Linux, via /proc); null se não achar. */
  public async writerCommandLine(file: string): Promise<string | null> {
    const pids = (await fs.readdir(this.procDir).catch(() => [])).filter((name) => /^\d+$/.test(name));
    for (const pid of pids) {
      const comm = (await fs.readFile(path.join(this.procDir, pid, 'comm'), 'utf8').catch(() => '')).trim();
      if (SHELLS.has(comm) && (await this.holds(pid, file))) {
        return (await fs.readFile(path.join(this.procDir, pid, 'cmdline'), 'utf8').catch(() => '')).replace(/\0/g, ' ');
      }
    }
    return null;
  }

  private async holds(pid: string, file: string): Promise<boolean> {
    const fdDir = path.join(this.procDir, pid, 'fd');
    for (const fd of await fs.readdir(fdDir).catch(() => [])) {
      if ((await fs.readlink(path.join(fdDir, fd)).catch(() => '')).startsWith(file)) {
        return true;
      }
    }
    return false;
  }
}

function defaultTmpRoots(): ReadonlyArray<string> {
  const uid = process.getuid?.() ?? 0;
  const bases = [process.env['CLAUDE_CODE_TMPDIR'], os.tmpdir(), '/tmp'].filter((base): base is string => Boolean(base?.trim()));
  return bases.map((base) => path.join(base, `claude-${uid}`));
}

/** Compara comando e linha de comando sem aspas, barras e espaços (o Claude cita o comando no `eval`). */
export function commandLineRuns(commandLine: string, command: string): boolean {
  const squash = (text: string) => text.replace(/['"\\\s]/g, '');
  const wanted = squash(command);
  return wanted.length > 0 && squash(commandLine).includes(wanted);
}
