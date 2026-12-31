import { type ServerDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { copyText, needsConfirm, sortServers, tabsLabel, usedBytes } from './panelItems';

const server = (id: string, changes: Partial<ServerDto> = {}): ServerDto => ({
  id,
  pid: 1,
  title: id,
  folder: `/p/${id}`,
  name: 'node',
  ports: [3333],
  memoryBytes: 10,
  state: 'ligado',
  reason: null,
  canStart: true,
  tabs: [{ id: 't1', title: 'login' }],
  orphan: false,
  unseen: false,
  ...changes
});

describe('painel de servidores: modelo', () => {
  it('o que a aba aberta usa vem primeiro e o de aba fechada continua no fim', () => {
    const items = [server('a', { tabs: [{ id: 't2', title: 'x' }] }), server('b'), server('c', { orphan: true, tabs: [] })];
    expect(sortServers(items, 't1').map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });

  it('abas: a aberta primeiro, duas à vista e "+N"', () => {
    const tabs = [{ id: 't2', title: 'contratos' }, { id: 't3', title: 'faturas' }, { id: 't1', title: 'login' }];
    expect(tabsLabel(server('a', { tabs }), 't1')).toBe('login, contratos +1');
    expect(tabsLabel(server('a', { orphan: true, tabs: [] }), 't1')).toBe('sem aba');
  });

  it('confirma quando outra aba usa ou o dono não é a aberta', () => {
    expect(needsConfirm(server('a'), 't1')).toBe(false);
    expect(needsConfirm(server('a', { tabs: [{ id: 't2', title: 'x' }] }), 't1')).toBe(true);
    expect(needsConfirm(server('a', { orphan: true, tabs: [] }), 't1')).toBe(true);
  });

  it('em uso soma os itens; copiar não leva linha de comando', () => {
    expect(usedBytes([server('a'), server('b')])).toBe(20);
    expect(copyText(server('api'))).toBe('api · node · http://localhost:3333 · /p/api · login');
  });
});
