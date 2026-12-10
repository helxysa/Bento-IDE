import { describe, expect, it } from 'vitest';
import { toClaudePanelWidthEvent } from './ClaudePanelWidthIpcController';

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
