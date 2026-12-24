import { type TaskTabDto } from '@bento/core-domain';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RenameTaskMenu } from './RenameTaskMenu';

const base = { id: 't', index: 1, title: 'Login', status: 'active', workspaceDirectory: '/p', isRootTab: false, branchName: null } as const;
const render = (tab: object) => renderToStaticMarkup(<RenameTaskMenu tab={tab as unknown as TaskTabDto} onRenameTask={async () => null} />);

describe('RenameTaskMenu', () => {
  it('aparece só em aba com branch própria (worktree do create_worktree)', () => {
    const own = render({ ...base, checkouts: [{ repositoryPath: '.', directory: '/p/worktrees/login', branchName: 'login', baseBranch: 'main' }] });
    expect(own).toContain('data-testid="rename-task-button"');
    expect(own).toContain('Renomear tarefa');
    expect(render({ ...base, isRootTab: true, checkouts: [] })).toBe('');
    expect(render({ ...base, branchName: 'dela', keepsWorktree: true, checkouts: [] })).toBe('');
  });
});
