import { describe, expect, it } from 'vitest';
import { listWorktrees } from './worktreeList';

describe('listWorktrees', () => {
  it('lê pasta, branch e trava, na ordem do git, com a quebra de linha do Linux ou do Windows', async () => {
    const output = 'worktree /p\nHEAD 1\nbranch refs/heads/main\n\nworktree /w/b c\nHEAD 2\ndetached\nlocked em uso\n\n';
    const expected = [
      { directory: '/p', branchName: 'main', locked: false },
      { directory: '/w/b c', branchName: null, locked: true }
    ];
    expect(await listWorktrees(async () => output, '/p')).toEqual(expected);
    expect(await listWorktrees(async () => output.replaceAll('\n', '\r\n'), '/p')).toEqual(expected);
    expect(await listWorktrees(async () => '', '/p')).toEqual([]);
  });

  it('falha do git sobe: cada um decide o que ela significa', async () => {
    await expect(listWorktrees(async () => Promise.reject(new Error('sem git')), '/p')).rejects.toThrow('sem git');
  });
});
