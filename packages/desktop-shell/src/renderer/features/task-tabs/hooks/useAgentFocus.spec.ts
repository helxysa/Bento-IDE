import { describe, expect, it, vi } from 'vitest';
import { selectAgentTarget } from './useAgentFocus';

async function click(showCli?: boolean, projectId = 'p1') {
  const options = { projectId: 'p1', switchTab: vi.fn(async () => undefined), showClaudeCli: vi.fn(), onOpenAgent: vi.fn() };
  selectAgentTarget(options, { workspaceId: 'w1', projectId, tabId: 't2', ...(showCli === undefined ? {} : { showCli }) });
  await Promise.resolve();
  return options;
}

describe('clique num agente', () => {
  it('pela lateral troca a aba sem ligar o CLI; pelo Quadro liga', async () => {
    const sidebar = await click(false);
    expect(sidebar.switchTab).toHaveBeenCalledWith('t2');
    expect(sidebar.showClaudeCli).not.toHaveBeenCalled();
    expect((await click()).showClaudeCli).toHaveBeenCalledWith('t2');
  });

  it('em outro projeto pede ao App', async () => {
    const other = await click(false, 'p2');
    expect(other.onOpenAgent).toHaveBeenCalled();
    expect(other.switchTab).not.toHaveBeenCalled();
  });
});
