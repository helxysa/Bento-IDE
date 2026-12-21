import { describe, expect, it } from 'vitest';
import { type MainAreaLike, type RelayoutWidget, relayoutShell, relayoutTargets } from './shellRelayout.js';

const widget = (name: string, isVisible = true): RelayoutWidget & { name: string } => ({ name, isVisible });

function mainArea(tabBars: RelayoutWidget[], widgets: RelayoutWidget[], isVisible = true): MainAreaLike & { name: string } {
  return { name: 'main', isVisible, tabBars: () => tabBars, widgets: () => widgets };
}

function recorder(): { calls: string[]; messenger: Parameters<typeof relayoutShell>[2] } {
  const calls: string[] = [];
  const nameOf = (target: RelayoutWidget): string => (target as { name: string }).name;
  return {
    calls,
    messenger: {
      fit: (target) => calls.push(`fit:${nameOf(target)}`),
      resize: (target) => calls.push(`resize:${nameOf(target)}`)
    }
  };
}

describe('relayout do shell quando o painel do Claude muda', () => {
  it('remede a área principal, as barras de abas e os editores visíveis', () => {
    const area = mainArea([widget('abas')], [widget('editor'), widget('editor-oculto', false)]);
    expect(relayoutTargets(area).map((target) => (target as { name: string }).name)).toEqual(['main', 'abas', 'editor']);
  });

  it('primeiro o fit do split (mínimos e máximos novos), depois o resize de fora para dentro', () => {
    const { calls, messenger } = recorder();
    relayoutShell(widget('split'), mainArea([widget('abas')], [widget('editor')]), messenger);
    expect(calls).toEqual(['fit:split', 'resize:main', 'resize:abas', 'resize:editor']);
  });

  it('sem split visível (Theia ainda montando): só remede a área principal', () => {
    const { calls, messenger } = recorder();
    relayoutShell(undefined, mainArea([], [widget('editor')]), messenger);
    relayoutShell(widget('split', false), mainArea([], []), messenger);
    expect(calls).toEqual(['resize:main', 'resize:editor', 'resize:main']);
  });

  it('área principal escondida: nada a remedir', () => {
    const { calls, messenger } = recorder();
    relayoutShell(widget('split'), mainArea([widget('abas', false)], [widget('editor', false)], false), messenger);
    expect(calls).toEqual(['fit:split']);
  });
});
