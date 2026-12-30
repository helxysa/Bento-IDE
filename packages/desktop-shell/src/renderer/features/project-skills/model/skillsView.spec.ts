import { describe, expect, it } from 'vitest';
import { type ProjectSkillsDto } from '@bento/core-domain';
import { canInstallAll, chipStateOf, dismissOfferForSession, newSkillsOf, primaryActionOf, shouldOfferInstall, skillsNoticeToShow } from './skillsView';

const dto = (statuses: ProjectSkillsDto['skills'][number]['status'][], offerInstall = false, projectId = 'p1'): ProjectSkillsDto => ({
  projectId,
  offerInstall,
  changedNow: [],
  skills: statuses.map((status, at) => ({ name: `bento-${at}`, summary: 's', version: 1, status, owned: status !== 'missing' }))
});

describe('chip e painel das skills', () => {
  it('verde com tudo em dia (editada conta como em dia); bolinha com falta ou atualização', () => {
    expect(chipStateOf(null)).toBe('unknown');
    expect(chipStateOf(dto(['installed', 'edited']))).toBe('ok');
    expect(chipStateOf(dto(['installed', 'missing']))).toBe('attention');
    expect(chipStateOf(dto(['update-available']))).toBe('attention');
  });

  it('botão da linha e "Instalar todas"', () => {
    const [missing, update, edited] = dto(['missing', 'update-available', 'edited']).skills;
    expect(missing && primaryActionOf(missing)).toBe('install');
    expect(update && primaryActionOf(update)).toBe('update');
    expect(edited && primaryActionOf(edited)).toBeNull();
    expect(canInstallAll(dto(['installed', 'missing']))).toBe(true);
    expect(canInstallAll(dto(['installed', 'update-available']))).toBe(false);
  });

  it('projeto com só uma instalada: bolinha, "Instalar todas" e as que faltam como novas', () => {
    const onlyFirst = dto(['installed', 'missing', 'missing', 'missing', 'missing', 'missing'], true);
    expect(chipStateOf(onlyFirst)).toBe('attention');
    expect(canInstallAll(onlyFirst)).toBe(true);
    expect(newSkillsOf(onlyFirst)).toEqual(['bento-1', 'bento-2', 'bento-3', 'bento-4', 'bento-5']);
    expect(newSkillsOf(dto(['missing', 'missing']))).toEqual([]);
    expect(newSkillsOf(null)).toEqual([]);
  });

  it('"Agora não" some com a pergunta só daquele projeto nesta sessão', () => {
    expect(shouldOfferInstall(dto(['missing'], true, 'a'))).toBe(true);
    dismissOfferForSession('a');
    expect(shouldOfferInstall(dto(['missing'], true, 'a'))).toBe(false);
    expect(shouldOfferInstall(dto(['missing'], true, 'b'))).toBe(true);
    expect(shouldOfferInstall(dto(['missing'], false, 'b'))).toBe(false);
  });
});

/** O aviso cobre a IDE (e o CLI): só abre a pedido. */
describe('aviso de skills (R87)', () => {
  const pending = { panelOpen: false, offerPending: true, reopenPending: true };

  it('não abre sozinho', () => {
    expect(skillsNoticeToShow({ ...pending, asked: false })).toBeNull();
  });

  it('a pedido, mostra a instalação antes do reabrir; com o painel aberto, nenhum', () => {
    expect(skillsNoticeToShow({ ...pending, asked: true })).toBe('offer');
    expect(skillsNoticeToShow({ ...pending, asked: true, offerPending: false })).toBe('reopen');
    expect(skillsNoticeToShow({ ...pending, asked: true, panelOpen: true })).toBeNull();
  });
});
