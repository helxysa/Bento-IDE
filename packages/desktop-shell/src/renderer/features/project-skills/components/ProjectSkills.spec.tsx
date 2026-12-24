import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type ProjectSkillsDto } from '@bento/core-domain';
import { SkillsChip } from './SkillsChip';
import { SkillsPanel } from './SkillsPanel';
import { ReopenClaudeOffer, SkillsOffer } from './SkillsPopovers';

const noop = () => undefined;

const SKILLS: ProjectSkillsDto = {
  projectId: 'p1',
  offerInstall: false,
  changedNow: [],
  skills: [
    { name: 'bento-abas', summary: 'Abas e worktrees', version: 2, status: 'installed', owned: true },
    { name: 'bento-quadro', summary: 'Quadro', version: 1, status: 'missing', owned: false },
    { name: 'bento-fluxos', summary: 'Fluxos', version: 3, status: 'update-available', owned: true },
    { name: 'bento-meu', summary: 'Meu', version: 1, status: 'edited', owned: false }
  ]
};

function panel(overrides: Partial<Parameters<typeof SkillsPanel>[0]> = {}): string {
  return renderToStaticMarkup(
    <SkillsPanel skills={SKILLS} error={null} pending={null} onClose={noop} onInstall={noop} onRemove={noop} onReopenClaude={null} {...overrides} />
  );
}

describe('chip "Skills" da barra', () => {
  it('verde com tudo em dia, bolinha quando falta algo, neutro lendo', () => {
    const ok = renderToStaticMarkup(<SkillsChip state="ok" open={false} onClick={noop} />);
    expect(ok).toContain('text-emerald-300');
    expect(ok).not.toContain('skills-attention-dot');
    const attention = renderToStaticMarkup(<SkillsChip state="attention" open={false} onClick={noop} />);
    expect(attention).toContain('data-testid="skills-attention-dot"');
    expect(attention).not.toContain('text-emerald-300');
    expect(renderToStaticMarkup(<SkillsChip state="unknown" open={false} onClick={noop} />)).toContain('>Skills<');
  });
});

describe('painel das skills', () => {
  it('cada skill com estado e botões certos; editada por outra pessoa sem botões', () => {
    const html = panel();
    expect(html).toContain('data-testid="skills-panel"');
    expect(html).toContain('2 de 4 no projeto');
    expect(html).toContain('Instalada');
    expect(html).toContain('Não instalada');
    expect(html).toContain('Atualização disponível');
    expect(html).toContain('Editada por você');
    expect(html).toContain('data-testid="skill-install-bento-quadro"');
    expect(html).toContain('data-testid="skill-update-bento-fluxos"');
    expect(html).toContain('data-testid="skill-remove-bento-abas"');
    expect(html).not.toContain('skill-remove-bento-quadro');
    expect(html).not.toContain('skill-remove-bento-meu');
    expect(html).not.toContain('skill-update-bento-meu');
    expect(html).toContain('não tem a marca do Bento');
    expect(html).not.toContain('skills-panel-reopen');
  });

  it('"Instalar todas" só com alguma faltando; reabrir o Claude depois de instalar', () => {
    const allIn: ProjectSkillsDto = { ...SKILLS, skills: SKILLS.skills.filter((skill) => skill.status !== 'missing') };
    expect(panel({ skills: allIn })).toMatch(/data-testid="skills-install-all" disabled=""/);
    expect(panel()).not.toMatch(/data-testid="skills-install-all" disabled=""/);
    expect(panel({ onReopenClaude: noop })).toContain('Reabrir o Claude (mantém a conversa)');
    expect(panel({ error: 'falhou' })).toContain('falhou');
  });
});

describe('pergunta da barra', () => {
  it('oferece instalar, agora não e nunca neste projeto', () => {
    const html = renderToStaticMarkup(<SkillsOffer newSkills={[]} busy={false} error={null} onInstall={noop} onLater={noop} onNever={noop} />);
    expect(html).toContain('Este projeto ainda não tem as skills do Bento.');
    const fresh = renderToStaticMarkup(<SkillsOffer newSkills={['bento-quadro', 'bento-editor']} busy={false} error={null} onInstall={noop} onLater={noop} onNever={noop} />);
    expect(fresh).toContain('Skills novas do Bento para este projeto: bento-quadro, bento-editor.');
    for (const id of ['skills-offer-install', 'skills-offer-later', 'skills-offer-never']) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(html).toContain('Nunca neste projeto');
  });

  it('depois de instalar com o Claude aberto, oferece reabrir mantendo a conversa', () => {
    const html = renderToStaticMarkup(<ReopenClaudeOffer onReopen={noop} onDismiss={noop} />);
    expect(html).toContain('Reabrir o Claude (mantém a conversa)');
  });
});
