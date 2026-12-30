import { describe, expect, it } from 'vitest';
import { toClaudePanelStateEvent, toClaudePanelWidthEvent, toReadyReport } from './ClaudePanelWidthIpcController';

describe('aviso da largura do painel do Claude CLI (view do Theia → barra do Bento)', () => {
  it('a aba vem do remetente e a largura é arredondada', () => {
    expect(toClaudePanelWidthEvent('tab-1', 731.6)).toEqual({ tabId: 'tab-1', widthPx: 732 });
  });

  it('view que não é de aba nenhuma: ignora', () => {
    expect(toClaudePanelWidthEvent(null, 700)).toBeNull();
  });

  it('payload inválido: ignora', () => {
    expect(toClaudePanelWidthEvent('tab-1', 'x')).toBeNull();
    expect(toClaudePanelWidthEvent('tab-1', 0)).toBeNull();
    expect(toClaudePanelWidthEvent('tab-1', Number.NaN)).toBeNull();
    expect(toClaudePanelWidthEvent('tab-1', { tabId: 'outra', widthPx: 700 })).toBeNull();
  });
});

describe('toClaudePanelStateEvent', () => {
  it('a aba vem do remetente; estado fora da lista ou view desconhecida são ignorados', () => {
    expect(toClaudePanelStateEvent('t', { state: 'closed', tabId: 'outra' })).toEqual({ tabId: 't', state: 'closed' });
    expect(toClaudePanelStateEvent('t', { state: 'aberto' })).toBeNull();
    expect(toClaudePanelStateEvent(null, { state: 'closed' })).toBeNull();
  });
});

describe('toReadyReport', () => {
  it('só as duas etapas conhecidas, e só de view de aba', () => {
    expect(toReadyReport('t', 'ide')).toEqual({ tabId: 't', stage: 'ide' });
    expect(toReadyReport('t', 'cli')).toEqual({ tabId: 't', stage: 'cli' });
    expect(toReadyReport('t', 'outra')).toBeNull();
    expect(toReadyReport('t', { stage: 'ide' })).toBeNull();
    expect(toReadyReport(null, 'ide')).toBeNull();
  });
});
