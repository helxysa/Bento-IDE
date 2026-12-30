import { describe, expect, it } from 'vitest';
import { resolveClaudePanelWidth, targetClaudeWidth, widthWorthReporting } from './claudePanelWidth.js';

describe('largura do painel do Claude CLI no Theia', () => {
  it('primeiro uso (painel fechado): aplica o padrão pedido', () => {
    expect(resolveClaudePanelWidth({ currentWidth: null, requested: 420 })).toBe(420);
  });

  it('trocar de aba: este Theia está com outra largura, aplica a última do projeto', () => {
    expect(resolveClaudePanelWidth({ currentWidth: 420, requested: 760 })).toBe(760);
  });

  it('já na largura certa (foco, reativar, voltar): não mexe', () => {
    expect(resolveClaudePanelWidth({ currentWidth: 760, requested: 760 })).toBeNull();
    expect(resolveClaudePanelWidth({ currentWidth: 761.5, requested: 760 })).toBeNull();
  });

  it('reabrir o painel escondido: aplica a última largura (não o padrão)', () => {
    expect(resolveClaudePanelWidth({ currentWidth: null, requested: 760 })).toBe(760);
  });
});

describe('aviso de largura ao Bento', () => {
  it('avisa a medida nova arredondada', () => {
    expect(widthWorthReporting(731.4, null)).toBe(731);
    expect(widthWorthReporting(900, 731)).toBe(900);
  });

  it('não avisa painel fechado nem medida repetida (sem laço)', () => {
    expect(widthWorthReporting(undefined, null)).toBeNull();
    expect(widthWorthReporting(0, null)).toBeNull();
    expect(widthWorthReporting(732, 731)).toBeNull();
  });
});

/** Cenários L1 a L3 e L5. */
describe('largura devida do CLI', () => {
  it('primeira abertura: 40% da janela', () => {
    expect(targetClaudeWidth({ saved: null, windowWidth: 1920, leftWidth: 300 })).toBe(768);
  });

  it('tela estreita: cede para o editor, sem passar do piso de 280', () => {
    expect(targetClaudeWidth({ saved: null, windowWidth: 1100, leftWidth: 300 })).toBe(320);
    expect(targetClaudeWidth({ saved: 900, windowWidth: 800, leftWidth: 300 })).toBe(280);
  });

  it('o que a pessoa escolheu vale mesmo abaixo de 40%', () => {
    expect(targetClaudeWidth({ saved: 350, windowWidth: 1920, leftWidth: 300 })).toBe(350);
  });
});
