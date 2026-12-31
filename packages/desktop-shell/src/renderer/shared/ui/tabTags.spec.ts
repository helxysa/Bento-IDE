import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addTabTag, namedTab, removeTabTag, tabTags, tagChange } from './tabTags';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());

describe('catálogo de tags', () => {
  it('começa com feat, fix e improv; lixo cai no padrão; esvaziado continua vazio', () => {
    expect(tabTags()).toEqual(['feat', 'fix', 'improv']);
    store.set('bento.tabTags', '{oi');
    expect(tabTags()).toEqual(['feat', 'fix', 'improv']);
    ['feat', 'fix', 'improv'].forEach(removeTabTag);
    store.set('bento.tabTags', JSON.stringify(tabTags()));
    expect(tabTags()).toEqual([]);
  });

  it('cria, devolve a grafia existente na repetida, recusa inválida e a 21ª', () => {
    expect(addTabTag(' docs: ')).toBe('docs');
    expect(addTabTag('FEAT')).toBe('feat');
    expect(addTabTag('  ')).toBeNull();
    for (let index = tabTags().length; index < 20; index += 1) {
      addTabTag(`t${index}`);
    }
    expect(addTabTag('demais')).toBeNull();
    expect(tabTags()).toHaveLength(20);
  });

  it('nome digitado vira tag e título; vazio não manda título', () => {
    expect(namedTab('feat: login')).toEqual({ tag: 'feat', title: 'login' });
    expect(namedTab('login')).toEqual({ title: 'login' });
    expect(namedTab('feat:')).toEqual({ tag: 'feat' });
    expect(namedTab('  ')).toEqual({});
  });

  it('marcar uma aba tira o prefixo cadastrado do nome, sem esvaziar', () => {
    expect(tagChange('feat: x', 'improv')).toEqual({ tag: 'improv', title: 'x' });
    expect(tagChange('x', 'improv')).toEqual({ tag: 'improv' });
    expect(tagChange('feat:', 'feat')).toEqual({ tag: 'feat' });
    expect(tagChange('feat: x', null)).toEqual({ tag: null });
  });
});
