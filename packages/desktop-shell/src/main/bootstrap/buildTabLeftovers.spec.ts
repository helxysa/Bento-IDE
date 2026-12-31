import { describe, expect, it, vi } from 'vitest';
import { tabLeftoversOf } from './buildTabLeftovers';

const owner = () => ({ removeTab: vi.fn(async () => undefined), pruneExcept: vi.fn(async () => undefined) });

describe('o que a aba fechada deixa em disco', () => {
  it('fechar limpa em todos os donos, e a falha de um não segura os outros', async () => {
    const failing = { removeTab: vi.fn(async () => Promise.reject(new Error('EACCES'))), pruneExcept: vi.fn() };
    const other = owner();
    await tabLeftoversOf([failing, other], async () => []).remove('t1');
    expect(other.removeTab).toHaveBeenCalledWith('t1');
  });

  it('na abertura poda pelos ids abertos; registro ilegível não poda nada', async () => {
    const files = owner();
    tabLeftoversOf([files], async () => [{ id: 't1' }]);
    await vi.waitFor(() => expect(files.pruneExcept).toHaveBeenCalledWith(new Set(['t1'])));
    const untouched = owner();
    tabLeftoversOf([untouched], async () => Promise.reject(new Error('corrompido')));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(untouched.pruneExcept).not.toHaveBeenCalled();
  });
});
