import { describe, expect, it, vi } from 'vitest';
import { saveTabName, saveTaskName } from './tabTitleChanges';

function api(tagOk = true) {
  return {
    rename: vi.fn(async () => ({ ok: true }) as never),
    setTag: vi.fn(async () => ({ ok: tagOk }) as never)
  };
}

describe('nome digitado numa aba', () => {
  it('com prefixo cadastrado vai tag e nome numa chamada; sem prefixo, só o nome', async () => {
    const bridge = api();
    await saveTabName(bridge, 't', 'feat: login');
    expect(bridge.setTag).toHaveBeenCalledWith('t', 'feat', 'login');
    expect(bridge.rename).not.toHaveBeenCalled();
    await saveTabName(bridge, 't', 'login');
    expect(bridge.rename).toHaveBeenCalledWith('t', 'login');
  });

  it('"Renomear tarefa": marca antes de trocar a branch; só a tag não renomeia; falha na tag para', async () => {
    const bridge = api();
    await saveTaskName(bridge, 't', 'fix: x');
    expect(bridge.setTag).toHaveBeenCalledWith('t', 'fix');
    expect(bridge.rename).toHaveBeenCalledWith('t', 'x', true);
    const only = api();
    await saveTaskName(only, 't', 'feat:');
    expect(only.rename).not.toHaveBeenCalled();
    const failing = api(false);
    await saveTaskName(failing, 't', 'feat: x');
    expect(failing.rename).not.toHaveBeenCalled();
  });
});
