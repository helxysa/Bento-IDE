import { describe, expect, it } from 'vitest';
import { type WorkspaceDto } from '@bento/core-domain';
import { resolveAgentTarget } from './useAgentNavigation';

const workspaces = [
  { id: 'w1', projects: [{ id: 'p1' }, { id: 'p2' }] },
  { id: 'w2', projects: [] }
] as unknown as WorkspaceDto[];

describe('para onde o clique leva', () => {
  it('sem projeto entra no primeiro; sem aba só abre o projeto; workspace vazio não leva a lugar nenhum', () => {
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w1', projectId: null, tabId: null })).toMatchObject({ project: { id: 'p1' }, tabId: null });
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w1', projectId: 'p2', tabId: null })).toMatchObject({ project: { id: 'p2' } });
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w2', projectId: null, tabId: null })).toBeNull();
  });

  it('a marca de não ligar o CLI chega ao shell', () => {
    expect(resolveAgentTarget(workspaces, { workspaceId: 'w1', projectId: 'p1', tabId: 't1', showCli: false })).toMatchObject({ showCli: false });
  });
});
