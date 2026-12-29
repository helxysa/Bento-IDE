import { describe, expect, it, vi } from 'vitest';
import {
  savedPanelWidth,
  rememberPanelWidth,
  terminalModeScope
} from './claudePanelMemory';

/** O CLI ligado é um só (R86). */
describe('CLI sempre aberto', () => {
  it('o escopo da largura é workspace + projeto da aba', () => {
    expect(terminalModeScope({ workspaceId: 'w1', projectId: 'p1' })).toBe('w1:p1');
    expect(terminalModeScope(null)).toBeNull();
  });

  it('começa fechado; ligado ou desligado, vale depois de fechar o app', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) });
    for (const value of [true, false]) {
      vi.resetModules();
      const first = await import('./claudePanelMemory');
      first.rememberTerminalMode(value);
      vi.resetModules();
      expect((await import('./claudePanelMemory')).rememberedTerminalMode()).toBe(value);
    }
    store.clear();
    vi.resetModules();
    expect((await import('./claudePanelMemory')).rememberedTerminalMode()).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe('largura do painel do CLI por projeto (vale para todas as abas do projeto)', () => {
  it('primeiro uso: nada guardado', () => {
    expect(savedPanelWidth('wl1:p')).toBeNull();
    expect(savedPanelWidth(null)).toBeNull();
  });

  it('trocar de aba, focar e voltar: pede a última largura real, não o padrão', () => {
    expect(rememberPanelWidth('wl2:p', 760.4)).toBe(true);
    // outra aba do mesmo projeto, depois foco, depois a aba de origem: sempre a mesma largura
    expect(savedPanelWidth('wl2:p')).toBe(760);
    expect(savedPanelWidth('wl2:p')).toBe(760);
  });

  it('a última medida vence, inclusive diminuir de propósito', () => {
    rememberPanelWidth('wl3:p', 900);
    rememberPanelWidth('wl3:p', 500);
    expect(savedPanelWidth('wl3:p')).toBe(500);
  });

  it('medida repetida, zero ou sem escopo não muda nada (evita laço com o Theia)', () => {
    rememberPanelWidth('wl4:p', 700);
    expect(rememberPanelWidth('wl4:p', 700.2)).toBe(false);
    expect(rememberPanelWidth('wl4:p', 0)).toBe(false);
    expect(rememberPanelWidth(null, 650)).toBe(false);
    expect(savedPanelWidth('wl4:p')).toBe(700);
  });

  it('não vaza entre workspaces nem entre projetos', () => {
    rememberPanelWidth('wl5:p', 800);
    expect(savedPanelWidth('wl6:p')).toBeNull();
    expect(savedPanelWidth('wl5:q')).toBeNull();
  });
});

describe('largura do CLI depois de fechar o app', () => {
  it('fica guardada no localStorage e volta na próxima abertura', async () => {
    const store = new Map<string, string>();
    const fake = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    vi.stubGlobal('localStorage', fake);
    vi.resetModules();
    const first = await import('./claudePanelMemory');
    expect(first.rememberPanelWidth('w:p', 612)).toBe(true);
    vi.resetModules();
    const reopened = await import('./claudePanelMemory');
    expect(reopened.savedPanelWidth('w:p')).toBe(612);
    vi.unstubAllGlobals();
  });
});

describe('largura do CLI guardada: o que não vale (L6 e piso)', () => {
  it('ignora a chave antiga e medida abaixo de 280', async () => {
    const store = new Map([['bento.claudePanelWidths', '{"w:p":420}'], ['bento.claudePanelWidths.v2', '{"w:q":150}']]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: () => undefined });
    vi.resetModules();
    const memory = await import('./claudePanelMemory');
    expect([memory.savedPanelWidth('w:p'), memory.savedPanelWidth('w:q'), memory.rememberPanelWidth('w:r', 279)]).toEqual([null, null, false]);
    vi.unstubAllGlobals();
  });
});
