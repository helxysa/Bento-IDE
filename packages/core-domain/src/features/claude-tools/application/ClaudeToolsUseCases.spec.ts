import { describe, expect, it, vi } from 'vitest';
import { type ClaudeToolsInventory } from '../domain/ClaudeTools';
import { type OpenClaudeSession } from '../domain/ClaudeToolsPorts';
import { GetClaudeToolsUseCase, PrepareClaudeToolsUseCase, ReopenOutdatedClaudesUseCase, SetClaudeToolUseCase } from './ClaudeToolsUseCases';

const INVENTORY: ClaudeToolsInventory = {
  plugins: [{ id: 'super@m', entry: { version: '1' }, enabled: true }],
  skills: [],
  mcps: [],
  marketplaces: {},
  warnings: ['aviso']
};
const TAB = { id: 't1', tmuxSessionName: 'bento_t1', workspaceDirectory: '/p/wt' };
const SESSION: OpenClaudeSession = { paneTitle: '✳ x', lastActivityEpochSec: 1, screen: '❯ ', configDir: '/acc' };

function fakes(session: OpenClaudeSession | null = SESSION) {
  const off = new Set<string>();
  let current = false;
  let busy = false;
  const apply = vi.fn(async () => ['não ligou']);
  return {
    off,
    apply,
    markCurrent: () => (current = true),
    setBusy: (value: boolean) => (busy = value),
    deps: {
      inventory: { projectOf: async () => '/p', read: async () => INVENTORY },
      projection: { apply },
      choices: {
        readOff: async () => off,
        setEnabled: async (_root: string, key: string, enabled: boolean) => void (enabled ? off.delete(key) : off.add(key))
      },
      stamps: { isCurrent: async () => current, write: async () => undefined, writeMcpConfig: async () => null },
      sessions: { read: async () => session, isRunningCommand: async () => busy },
      findTab: async (id: string) => (id === 't1' ? TAB : null),
      activeConfigDir: async () => '/active'
    }
  };
}

describe('extensões do Claude', () => {
  it('prepara aplicando na conta; sem conta própria não escreve nada', async () => {
    const { deps, apply } = fakes();
    const prepare = new PrepareClaudeToolsUseCase(deps);
    expect((await prepare.execute('t1', { workspaceDirectory: '/p/wt', configDir: '/acc' })).warnings).toEqual(['aviso', 'não ligou']);
    await prepare.execute('t1', { workspaceDirectory: '/p/wt', configDir: null });
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('lista com o desligado no projeto e diz se o Claude aberto está atrasado', async () => {
    const { deps, markCurrent } = fakes();
    await new SetClaudeToolUseCase(deps).execute('t1', 'plugin', 'super@m', false);
    const get = new GetClaudeToolsUseCase(deps);
    expect(await get.execute('t1')).toMatchObject({ items: [{ kind: 'plugin', name: 'super@m', enabled: false }], claudeOutdated: true });
    markCurrent();
    expect((await get.execute('t1')).claudeOutdated).toBe(false);
    await expect(get.execute('x')).rejects.toThrow('Aba não encontrada');
  });

  it('bloqueio ligado e Playwright do projeto rodando: avisa e registra; desligado, não', async () => {
    const { deps } = fakes({ ...SESSION, projectBrowser: true, denialPassed: true });
    const onDenialIgnored = vi.fn();
    const blocked = new GetClaudeToolsUseCase({ ...deps, blocksCompetingBrowsers: async () => true, onDenialIgnored });
    expect((await blocked.execute('t1')).warnings).toEqual(['aviso', expect.stringContaining('Playwright do projeto')]);
    expect(onDenialIgnored).toHaveBeenCalledWith('t1');
    const free = new GetClaudeToolsUseCase({ ...deps, blocksCompetingBrowsers: async () => false, onDenialIgnored });
    expect((await free.execute('t1')).warnings).toEqual(['aviso']);
    expect(onDenialIgnored).toHaveBeenCalledTimes(1);
  });

  it('Claude aberto antes do bloqueio: pede para reabrir, sem registrar que ele o ignorou', async () => {
    const { deps } = fakes({ ...SESSION, projectBrowser: true, denialPassed: false });
    const onDenialIgnored = vi.fn();
    const get = new GetClaudeToolsUseCase({ ...deps, blocksCompetingBrowsers: async () => true, onDenialIgnored });
    expect((await get.execute('t1')).warnings).toEqual(['aviso', expect.stringContaining('↺')]);
    expect(onDenialIgnored).not.toHaveBeenCalled();
  });

  it('reabre só o atrasado e parado; falha numa aba não segura as outras', async () => {
    const { deps, markCurrent, setBusy } = fakes();
    const reopen = vi.fn(async (tab: { id: string }) => {
      if (tab.id === 't0') {
        throw new Error('tmux');
      }
    });
    const onFailure = vi.fn();
    const useCase = new ReopenOutdatedClaudesUseCase({ ...deps, listTabs: async () => [{ ...TAB, id: 't0' }, TAB], reopen, onFailure, nowSec: () => 1000 });
    expect(await useCase.execute()).toEqual(['t1']);
    expect(onFailure).toHaveBeenCalledWith('t0', expect.any(Error));
    expect(reopen).toHaveBeenLastCalledWith(TAB, '/acc');
    setBusy(true);
    expect(await useCase.execute()).toEqual([]);
    setBusy(false);
    markCurrent();
    expect(await useCase.execute()).toEqual([]);
  });
});
