import { type TaskTabDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { bootstrapProjectTabs, type BootstrapProjectTabsDeps } from './bootstrapProjectTabs';

const tab = (id: string, status: string) => ({ id, status }) as unknown as TaskTabDto;

function harness(tabs: ReadonlyArray<TaskTabDto>) {
  const events: string[] = [];
  let releaseSwitch: () => void = () => undefined;
  const deps: BootstrapProjectTabsDeps = {
    list: async () => ({ ok: true, data: tabs }),
    setTabs: (all) => events.push(`tabs:${all.length}`),
    setActiveTabId: (id) => events.push(`active:${id}`),
    setError: (message) => events.push(`error:${message}`),
    openNewTab: async () => void events.push('new'),
    switchTab: (id) => new Promise<void>((resolve) => { events.push(`switch:${id}`); releaseSwitch = resolve; }),
    isCancelled: () => false,
    finish: () => events.push('finish')
  };
  return { deps, events, releaseSwitch: () => releaseSwitch() };
}

describe('bootstrapProjectTabs', () => {
  it('barra e aba escolhida aparecem e o "Iniciando" sai antes de a troca (lenta) terminar', async () => {
    const { deps, events, releaseSwitch } = harness([tab('a', 'background'), tab('b', 'active')]);
    const done = bootstrapProjectTabs(deps, null);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(events).toEqual(['tabs:2', 'active:b', 'finish', 'switch:b']);
    releaseSwitch();
    await done;
  });

  it('a aba lembrada vence a ativa; projeto sem abas abre uma antes de sair do "Iniciando"', async () => {
    const remembered = harness([tab('a', 'background'), tab('b', 'active')]);
    void bootstrapProjectTabs(remembered.deps, 'a');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(remembered.events).toContain('switch:a');
    const empty = harness([]);
    await bootstrapProjectTabs(empty.deps, null);
    expect(empty.events).toEqual(['new', 'finish']);
  });
});
