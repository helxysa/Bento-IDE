import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { SessionChangedFilesScanner } from './SessionChangedFiles';

const execFileAsync = promisify(execFile);
const tempDirs: string[] = [];
const git = (dir: string, ...args: string[]) => execFileAsync('/usr/bin/git', ['-C', dir, ...args]);

/** Repositório com `a.ts` commitado e duas worktrees fora dele: uma "nova" e uma "antiga". */
async function repoWithOutsideWorktrees(): Promise<{ repo: string; fresh: string; old: string }> {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-session-files-'));
  tempDirs.push(base);
  const repo = path.join(base, 'projeto');
  await fs.mkdir(repo);
  await fs.writeFile(path.join(repo, 'a.ts'), 'const a = 1;\n');
  await git(repo, 'init', '-q', '-b', 'main');
  await git(repo, 'config', 'user.email', 'dev@bento.local');
  await git(repo, 'config', 'user.name', 'Bento Dev');
  await git(repo, 'add', '.');
  await git(repo, 'commit', '-q', '-m', 'init');
  const fresh = path.join(base, 'projeto-wt', 'tarefa-nova');
  const old = path.join(base, 'projeto-wt', 'tarefa-antiga');
  await git(repo, 'worktree', 'add', '-q', '-b', 'nova', fresh);
  await git(repo, 'worktree', 'add', '-q', '-b', 'antiga', old);
  return { repo, fresh, old };
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('SessionChangedFilesScanner (git de verdade)', () => {
  it('lista o diff da pasta da aba, mais recente primeiro, com caminho absoluto', async () => {
    const { repo } = await repoWithOutsideWorktrees();
    await fs.writeFile(path.join(repo, 'a.ts'), 'const a = 2;\n');
    await fs.mkdir(path.join(repo, 'src'));
    await fs.writeFile(path.join(repo, 'src', 'novo.ts'), 'export {};\n');
    const older = new Date(Date.now() - 60_000);
    await fs.utimes(path.join(repo, 'a.ts'), older, older);

    const files = await new SessionChangedFilesScanner().scan({ workspaceDirectory: repo, sessionStartedAtMs: null });

    // Mais recente primeiro: o que o Claude acabou de mexer fica no topo.
    expect(files).toEqual([
      { path: path.join(repo, 'src', 'novo.ts'), label: 'src/novo.ts', group: '', status: 'created' },
      { path: path.join(repo, 'a.ts'), label: 'a.ts', group: '', status: 'modified' }
    ]);
  });

  it('inclui worktree de fora só com arquivo alterado depois que o Claude começou', async () => {
    const { repo, fresh, old } = await repoWithOutsideWorktrees();
    const startedAt = Date.now() - 60_000;
    await fs.writeFile(path.join(fresh, 'a.ts'), 'const a = 3;\n');
    await fs.writeFile(path.join(old, 'a.ts'), 'const a = 4;\n');
    const beforeSession = new Date(startedAt - 3_600_000);
    await fs.utimes(path.join(old, 'a.ts'), beforeSession, beforeSession);

    const files = await new SessionChangedFilesScanner().scan({ workspaceDirectory: repo, sessionStartedAtMs: startedAt });

    expect(files).toEqual([{ path: path.join(fresh, 'a.ts'), label: 'a.ts', group: 'tarefa-nova', status: 'modified' }]);
  });

  it('sem Claude na aba, worktrees de fora não entram', async () => {
    const { repo, fresh } = await repoWithOutsideWorktrees();
    await fs.writeFile(path.join(fresh, 'a.ts'), 'const a = 3;\n');

    const files = await new SessionChangedFilesScanner().scan({ workspaceDirectory: repo, sessionStartedAtMs: null });

    expect(files).toEqual([]);
  });

  it('aba numa worktree: a pasta principal do repositório conta como worktree de fora', async () => {
    const { repo, fresh } = await repoWithOutsideWorktrees();
    await fs.writeFile(path.join(repo, 'a.ts'), 'const a = 5;\n');

    const files = await new SessionChangedFilesScanner().scan({ workspaceDirectory: fresh, sessionStartedAtMs: Date.now() - 60_000 });

    expect(files).toEqual([{ path: path.join(repo, 'a.ts'), label: 'a.ts', group: 'projeto', status: 'modified' }]);
  });

  it('worktrees de fora são relidas no máximo a cada 10 s', async () => {
    const { repo, fresh } = await repoWithOutsideWorktrees();
    let now = 1_000_000;
    const scanner = new SessionChangedFilesScanner('/usr/bin/git', () => now);
    const scope = { workspaceDirectory: repo, sessionStartedAtMs: 0 };
    expect(await scanner.scan(scope)).toEqual([]);

    await fs.writeFile(path.join(fresh, 'a.ts'), 'const a = 6;\n');
    now += 5_000;
    expect(await scanner.scan(scope)).toEqual([]);
    now += 6_000;
    expect((await scanner.scan(scope)).map((file) => file.group)).toEqual(['tarefa-nova']);
  });
});
