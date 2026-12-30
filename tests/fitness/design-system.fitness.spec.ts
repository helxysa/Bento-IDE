import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';

const RENDERER_FILES = collectFiles(path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer'), ['.tsx']);

/** Tags JSX de um tipo com o className, para checar regras do docs/system-design.md. */
function classNamesOf(content: string, tag: string): string[] {
  const regex = new RegExp(`<${tag}\\b[^>]*className=(?:"([^"]*)"|\\{\`([^\`]*)\`\\})`, 'g');
  return [...content.matchAll(regex)].map((match) => match[1] ?? match[2] ?? '');
}

describe('FF-15: system design (docs/system-design.md)', () => {
  it('cabeçalhos e títulos usam a fonte do app, nunca mono', () => {
    const violations = RENDERER_FILES.filter((file) => {
      const content = fs.readFileSync(file, 'utf-8');
      return ['header', 'h1', 'h2', 'h3'].some((tag) => classNamesOf(content, tag).some((name) => name.includes('font-mono')));
    }).map(toRelativeRepoPath);
    expect(violations).toEqual([]);
  });

  it('modais (role="dialog") não aplicam fonte mono no container inteiro', () => {
    const violations = RENDERER_FILES.filter((file) => {
      const content = fs.readFileSync(file, 'utf-8');
      return /role="dialog"[\s\S]{0,600}?className="[^"]*font-mono/.test(content);
    }).map(toRelativeRepoPath);
    expect(violations).toEqual([]);
  });
});

describe('FF-15: barra de abas em segmentos da altura toda (docs/system-design.md, Controles)', () => {
  const RENDERER = path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer');
  const BAR_FILES = [
    'shared/ui/ToolbarButton.tsx',
    'features/task-tabs/components/PillTabItem.tsx',
    'features/task-tabs/components/NewTabBranchMenu.tsx',
    'features/task-tabs/components/BranchMetaSegment.tsx',
    'features/task-tabs/components/ClaudeCliToggleButton.tsx',
    'features/task-tabs/components/ClaudeRestartButton.tsx',
    'features/task-tabs/components/ClaudeAccountIndicator.tsx',
    'features/task-tabs/components/IdeTabActionButtons.tsx',
    'features/code-review/components/FilesChangedReviewCard.tsx'
  ];

  it('abas e botões da barra não voltam a ser caixinhas h-6 arredondadas', () => {
    const violations = BAR_FILES.filter((rel) => {
      const content = fs.readFileSync(path.join(RENDERER, rel), 'utf-8');
      return ['button', 'div', 'span'].some((tag) =>
        classNamesOf(content, tag).some((name) => /\bh-6\b/.test(name) && /\brounded-(md|full)\b/.test(name))
      );
    });
    expect(violations).toEqual([]);
  });
});

describe('FF-26: alvo de clique na Revisão (docs/system-design.md, Controles)', () => {
  const REVIEW_DIR = path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer/features/code-review/components');
  const SMALL_BUTTON = /\bh-(4|5|6)\b/;

  it('botão pequeno (h-4/h-5/h-6) tem área de clique de 32 px (HIT_AREA_*) e foco visível', () => {
    const violations = collectFiles(REVIEW_DIR, ['.tsx']).flatMap((file) => {
      const content = fs.readFileSync(file, 'utf-8');
      // `onClick={() => ...}` tem ">": a busca vai até o className do mesmo botão, sem parar no primeiro ">".
      return [...content.matchAll(/<button\b[\s\S]{0,500}?className=(?:"([^"]*)"|\{`([^`]*)`\})/g)]
        .map((match) => match[1] ?? match[2] ?? '')
        .filter((name) => SMALL_BUTTON.test(name) && !(name.includes('HIT_AREA_') && name.includes('FOCUS_RING')))
        .map((name) => `${toRelativeRepoPath(file)}: ${name.slice(0, 60)}`);
    });
    expect(violations).toEqual([]);
  });
});

describe('FF-15: barra de abas sem barra de rolagem (docs/system-design.md, Controles)', () => {
  it('a faixa rolável das abas esconde a barra, que cobria as abas', () => {
    const tabs = path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer/features/task-tabs/components');
    const strip = fs.readFileSync(path.join(tabs, 'TabStrip.tsx'), 'utf-8');
    expect(strip).toMatch(/overflow-x-auto \[scrollbar-width:none\]/);
    expect(fs.readFileSync(path.join(tabs, 'RoundedTmuxTabBar.tsx'), 'utf-8')).not.toContain('overflow-');
  });
});

describe('FF-27: hover instantâneo (docs/system-design.md, Controles)', () => {
  it('nada no renderer anima cor ou opacidade: o realce do hover aparece na hora, sem sensação de atraso', () => {
    const files = collectFiles(path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer'), ['.tsx', '.ts', '.css']);
    const violations = files
      .filter((file) => /\btransition-(colors|opacity|all)\b|transition:\s*(background|color|opacity|all)/.test(fs.readFileSync(file, 'utf-8')))
      .map(toRelativeRepoPath);
    expect(violations).toEqual([]);
  });
});
