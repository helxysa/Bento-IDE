import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { type EnsureTerminalSessionRequest } from '@bento/core-domain';
import { type JsonFileTaskTabRepository, type TmuxCliSessionAdapter } from '../features/task-tabs';
import { type WorktreeComposeEnvAdapter } from '../features/worktree-compose';
import { linkWorktreeCompose } from './linkWorktreeCompose';

type Resolver = (request: EnsureTerminalSessionRequest) => Promise<Record<string, string>>;

async function harness() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-link-compose-'));
  const worktree = path.join(root, 'wt');
  const plain = path.join(root, 'plain');
  await fs.mkdir(worktree);
  await fs.mkdir(path.join(plain, '.git'), { recursive: true });
  await fs.writeFile(path.join(worktree, '.git'), 'gitdir: /x/.git/worktrees/wt\n');
  let resolver: Resolver = async () => ({});
  const calls: unknown[] = [];
  const terminal = { setSessionEnvironment: (fn: Resolver) => void (resolver = fn) } as unknown as TmuxCliSessionAdapter;
  const compose = { envFor: async (request: unknown) => (calls.push(request), { environment: { COMPOSE_PROJECT_NAME: 'orig' }, notice: 'ok' }) } as unknown as WorktreeComposeEnvAdapter;
  const tab = { id: 't1', tmuxSessionName: 'bento_p_2_ab', workspaceDirectory: worktree, index: 2, portOffset: 20 };
  const tabs = { findAll: async () => [tab] } as unknown as JsonFileTaskTabRepository;
  linkWorktreeCompose(terminal, compose, tabs);
  const request = (sessionName: string, workingDirectory: string) => ({ sessionName, workingDirectory, tabIndex: 2, portOffset: 20 });
  return { resolve: (name: string, dir: string) => resolver(request(name, dir)), calls, worktree, plain, root };
}

describe('linkWorktreeCompose', () => {
  it('sessões da aba em worktree (terminal, _claude, _cmd) nascem com o compose da original', async () => {
    const h = await harness();
    for (const name of ['bento_p_2_ab', 'bento_p_2_ab_claude', 'bento_p_2_ab_cmd3']) {
      expect(await h.resolve(name, h.worktree)).toEqual({ COMPOSE_PROJECT_NAME: 'orig' });
    }
    expect(h.calls[0]).toEqual({ tabId: 't1', directory: h.worktree, tabIndex: 2, portOffset: 20 });
    await fs.rm(h.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it('pasta normal (.git pasta), outra pasta ou sessão sem aba: nada muda e o compose nem é lido', async () => {
    const h = await harness();
    expect(await h.resolve('bento_p_2_ab', h.plain)).toEqual({});
    expect(await h.resolve('bento_outra_1_cd', h.worktree)).toEqual({});
    expect(h.calls).toEqual([]);
    await fs.rm(h.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
});
