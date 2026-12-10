import { describe, expect, it } from 'vitest';
import { projectCountLabel, shortPath, visibleProjects } from './workspaceCardModel';

describe('cartão do workspace', () => {
  it('mostra os 3 primeiros projetos e conta o resto no "+N"', () => {
    expect(visibleProjects(['a', 'b', 'c', 'd', 'e'], false)).toEqual({ visible: ['a', 'b', 'c'], hiddenCount: 2 });
  });

  it('até 3 projetos, ou expandido, mostra todos e não tem "+N"', () => {
    expect(visibleProjects(['a', 'b', 'c'], false)).toEqual({ visible: ['a', 'b', 'c'], hiddenCount: 0 });
    expect(visibleProjects(['a', 'b', 'c', 'd'], true)).toEqual({ visible: ['a', 'b', 'c', 'd'], hiddenCount: 0 });
    expect(visibleProjects([], false)).toEqual({ visible: [], hiddenCount: 0 });
  });

  it('contagem no singular e no plural', () => {
    expect(projectCountLabel(0)).toBe('0 projetos');
    expect(projectCountLabel(1)).toBe('1 projeto');
    expect(projectCountLabel(4)).toBe('4 projetos');
  });

  it('caminho curto guarda só as duas últimas pastas', () => {
    expect(shortPath('/home/dev/Documentos/projetos/boss')).toBe('…/projetos/boss');
    expect(shortPath('C:\\dev\\apps\\web')).toBe('…/apps/web');
    expect(shortPath('/srv/app')).toBe('/srv/app');
  });
});
