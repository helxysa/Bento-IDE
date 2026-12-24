import { describe, expect, it } from 'vitest';
import { type CatalogSkill, isBentoSkillName, skillVerdict } from './ProjectSkill';

const catalog: CatalogSkill = { name: 'bento-abas', summary: 'Abas', version: 2, hash: 'novo' };

describe('estado da skill do Bento no projeto', () => {
  it('sem pasta = não instalada', () => {
    expect(skillVerdict(catalog, { exists: false, marker: null, hash: null })).toEqual({ status: 'missing', autoUpdate: false, owned: false });
  });

  it('igual ao catálogo = instalada', () => {
    expect(skillVerdict(catalog, { exists: true, marker: { version: 2, hash: 'novo' }, hash: 'novo' }).status).toBe('installed');
  });

  it('intocada (hash = marca) e catálogo mais novo: atualiza sozinha', () => {
    expect(skillVerdict(catalog, { exists: true, marker: { version: 1, hash: 'velho' }, hash: 'velho' })).toEqual({
      status: 'update-available',
      autoUpdate: true,
      owned: true
    });
  });

  it('editada à mão e catálogo mais novo: atualização disponível, nunca sozinha', () => {
    expect(skillVerdict(catalog, { exists: true, marker: { version: 1, hash: 'velho' }, hash: 'mexida' })).toEqual({
      status: 'update-available',
      autoUpdate: false,
      owned: true
    });
  });

  it('editada à mão na versão atual: editada por você', () => {
    expect(skillVerdict(catalog, { exists: true, marker: { version: 2, hash: 'novo' }, hash: 'mexida' }).status).toBe('edited');
  });

  it('catálogo mais velho que o instalado (app antigo) não desfaz a atualização', () => {
    expect(skillVerdict(catalog, { exists: true, marker: { version: 3, hash: 'futuro' }, hash: 'futuro' })).toEqual({
      status: 'installed',
      autoUpdate: false,
      owned: true
    });
  });

  it('pasta com o mesmo nome sem marca não é do Bento', () => {
    expect(skillVerdict(catalog, { exists: true, marker: null, hash: 'outra' })).toEqual({ status: 'edited', autoUpdate: false, owned: false });
  });

  it('só nomes bento-* sem barra nem ..', () => {
    expect(isBentoSkillName('bento-abas')).toBe(true);
    for (const bad of ['abas', 'bento-../x', 'bento-a/b', '../bento-abas', 'bento-', 'Bento-abas']) {
      expect(isBentoSkillName(bad), bad).toBe(false);
    }
  });
});
