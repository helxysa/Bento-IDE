import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WORKSPACE_COLORS } from '@bento/core-domain';
import { WORKSPACE_COLOR_TONES, WorkspaceColorEdge } from '../../../shared/ui';
import { movedOrder } from '../model/workspaceOrder';

describe('organizar workspaces na tela', () => {
  it('arrastar põe o cartão na posição do alvo; mover desloca uma casa; nas pontas não muda', () => {
    const ids = ['boss', 'bento', 'anti', 'flake'];
    expect(movedOrder(ids, 'flake', { targetId: 'boss' })).toEqual(['flake', 'boss', 'bento', 'anti']);
    expect(movedOrder(ids, 'boss', { targetId: 'anti' })).toEqual(['bento', 'anti', 'boss', 'flake']);
    expect(movedOrder(ids, 'bento', { delta: 1 })).toEqual(['boss', 'anti', 'bento', 'flake']);
    expect(movedOrder(ids, 'boss', { delta: -1 })).toEqual(ids);
    expect(movedOrder(ids, 'flake', { delta: 1 })).toEqual(ids);
  });

  it('toda cor do domínio tem tom do design system; sem cor ou cor desconhecida não desenha linha', () => {
    expect(Object.keys(WORKSPACE_COLOR_TONES).sort()).toEqual([...WORKSPACE_COLORS].sort());
    expect(Object.values(WORKSPACE_COLOR_TONES).every((tone) => /^bg-[a-z]+-400\/70$/.test(tone.line))).toBe(true);
    expect(renderToStaticMarkup(<WorkspaceColorEdge color="verde" side="left" />)).toContain('bg-emerald-400/70');
    expect(renderToStaticMarkup(<WorkspaceColorEdge color={null} side="left" />)).toBe('');
    expect(renderToStaticMarkup(<WorkspaceColorEdge color="neon" side="top" />)).toBe('');
  });
});
