import { describe, expect, it } from 'vitest';
import { closedPanelOfTab, closePanelOfTab, reopenPanelOfTab } from './claudePanelMemory';

/** Cenários M2 a M5: o CLI fechou ou falhou numa aba. */
describe('CLI fechado por aba', () => {
  it('apaga só na aba onde fechou, guarda o motivo da falha e um novo pedido limpa', () => {
    closePanelOfTab('a', null);
    closePanelOfTab('b', 'tmux sumiu');
    expect([closedPanelOfTab('a'), closedPanelOfTab('b'), closedPanelOfTab('c')]).toEqual([null, 'tmux sumiu', undefined]);
    reopenPanelOfTab('b');
    expect(closedPanelOfTab('b')).toBeUndefined();
  });
});
