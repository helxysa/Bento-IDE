import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSaved } from './usePanelWidth';

describe('painel de servidores: aberto ou encolhido é lembrado', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lê o que foi guardado; sem nada ou quebrado, encolhido', () => {
    const stored = (value: string | null) => vi.stubGlobal('localStorage', { getItem: () => value });
    stored('{"open":true,"widthPx":300}');
    expect(readSaved()).toBe(true);
    stored(null);
    expect(readSaved()).toBe(false);
    stored('{');
    expect(readSaved()).toBe(false);
  });
});
