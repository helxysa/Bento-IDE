import { describe, expect, it, vi } from 'vitest';
import {
  panelWidthToRequest,
  rememberPanelWidth,
  rememberTerminalMode,
  rememberedTerminalMode,
  terminalModeScope
} from './claudePanelMemory';

describe('memória do modo terminal do Claude (sobrevive à volta para a primeira página)', () => {
  it('o escopo é workspace + projeto da aba', () => {
    expect(terminalModeScope({ workspaceId: 'w1', projectId: 'p1' })).toBe('w1:p1');
    expect(terminalModeScope(null)).toBeNull();
  });

  it('sem nada guardado, começa no chat', () => {
    expect(rememberedTerminalMode('w1:p1')).toBe(false);
    expect(rememberedTerminalMode(null)).toBe(false);
  });

  it('guarda o CLI aberto e devolve ao voltar para o mesmo projeto', () => {
    rememberTerminalMode('w1:p1', true);
    expect(rememberedTerminalMode('w1:p1')).toBe(true);
    rememberTerminalMode('w1:p1', false);
    expect(rememberedTerminalMode('w1:p1')).toBe(false);
  });

  it('não vaza entre workspaces nem entre projetos', () => {
    rememberTerminalMode('w3:p3', true);
    expect(rememberedTerminalMode('w4:p3')).toBe(false);
    expect(rememberedTerminalMode('w3:p4')).toBe(false);
  });

  it('sem escopo (abas ainda carregando) não grava nada', () => {
    rememberTerminalMode(null, true);
    expect(rememberedTerminalMode(null)).toBe(false);
  });
});

describe('largura do painel do CLI por projeto (vale para todas as abas do projeto)', () => {
  it('primeiro uso: pede o padrão', () => {
    expect(panelWidthToRequest('wl1:p', 420)).toBe(420);
    expect(panelWidthToRequest(null, 420)).toBe(420);
  });

  it('trocar de aba, focar e voltar: pede a última largura real, não o padrão', () => {
    expect(rememberPanelWidth('wl2:p', 760.4)).toBe(true);
    // outra aba do mesmo projeto, depois foco, depois a aba de origem: sempre a mesma largura
    expect(panelWidthToRequest('wl2:p', 420)).toBe(760);
    expect(panelWidthToRequest('wl2:p', 420)).toBe(760);
  });

  it('a última medida vence, inclusive diminuir de propósito', () => {
    rememberPanelWidth('wl3:p', 900);
    rememberPanelWidth('wl3:p', 500);
    expect(panelWidthToRequest('wl3:p', 420)).toBe(500);
  });

  it('medida repetida, zero ou sem escopo não muda nada (evita laço com o Theia)', () => {
    rememberPanelWidth('wl4:p', 700);
    expect(rememberPanelWidth('wl4:p', 700.2)).toBe(false);
    expect(rememberPanelWidth('wl4:p', 0)).toBe(false);
    expect(rememberPanelWidth(null, 650)).toBe(false);
    expect(panelWidthToRequest('wl4:p', 420)).toBe(700);
  });

  it('não vaza entre workspaces nem entre projetos', () => {
    rememberPanelWidth('wl5:p', 800);
    expect(panelWidthToRequest('wl6:p', 420)).toBe(420);
    expect(panelWidthToRequest('wl5:q', 420)).toBe(420);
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
    expect(reopened.panelWidthToRequest('w:p', 320)).toBe(612);
    vi.unstubAllGlobals();
  });
});
