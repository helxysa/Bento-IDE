import { type TaskTabDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { dropMissingRequest, preferredTabOf, preferTab, rememberProjectTabs } from './projectTabsMemory';

const tabs = [{ id: 't1', projectId: 'pa' }, { id: 't2', projectId: 'pa' }] as unknown as TaskTabDto[];

describe('aba clicada na lateral (R89)', () => {
  it('vale em projeto não visitado e até ela ficar ativa', () => {
    preferTab('pa', 't2');
    expect(preferredTabOf('pa')).toBe('t2');
    rememberProjectTabs(tabs, 't1');
    expect(preferredTabOf('pa')).toBe('t2');
    rememberProjectTabs(tabs, 't2');
    expect(preferredTabOf('pa')).toBeNull();
  });

  it('pedido de aba que já não existe é esquecido quando a lista chega', () => {
    preferTab('pa', 'fechada');
    dropMissingRequest('pa', tabs);
    expect(preferredTabOf('pa')).toBeNull();
  });
});
