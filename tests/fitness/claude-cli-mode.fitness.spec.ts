import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const HOOK = fs.readFileSync(path.resolve(__dirname, '../../packages/desktop-shell/src/renderer/features/task-tabs/hooks/useClaudeTerminalMode.ts'), 'utf-8');

describe('FF-84: CLI sempre aberto, inteiro e à vista (R85 a R87)', () => {
  it('o modo não é guardado por projeto e entrar na aba limpa a marca antes de calcular o modo', () => {
    expect(HOOK).not.toMatch(/(remember|remembered)TerminalMode\(scope/);
    const enter = HOOK.indexOf('tabRef.current !== tabId');
    expect(enter).toBeGreaterThan(0);
    expect(enter).toBeLessThan(HOOK.indexOf('rememberedTerminalMode() &&'));
  });

  it('todo terminal criado refaz o ajuste quando a célula muda (R85)', () => {
    const guard = fs.readFileSync(path.resolve(__dirname, '../../packages/ide-workbench/bento-theia-extension/src/browser/BentoCommandMirrorContribution.ts'), 'utf-8');
    expect(guard).toContain('keepTerminalFitting(widget');
    expect(guard).toContain('this.terminals.onDidCreateTerminal(guard)');
  });

  it('o aviso de skills só cobre a IDE a pedido (R87)', () => {
    const popups = fs.readFileSync(path.resolve(__dirname, '../../packages/desktop-shell/src/renderer/features/project-skills/hooks/useSkillsPopups.ts'), 'utf-8');
    expect(popups).toContain('useCoverView(panelOpen || shown !== null)');
    expect(popups).toContain('asked: askedFor !== null');
  });
});
