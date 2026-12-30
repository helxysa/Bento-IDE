import { describe, expect, it } from 'vitest';
import { productionSources } from './fitness-sources';
import { expectWithinBaseline } from './ratchet';

const WINDOW = 8;

/** Linhas que contam para duplicação: sem import, vazias, comentários e só pontuação. */
function meaningfulLines(content: string): Array<{ text: string; line: number }> {
  return content
    .split('\n')
    .map((text, index) => ({ text: text.trim(), line: index + 1 }))
    .filter(({ text }) => text.length > 3 && !/^(import|export \{|\/\/|\*|\/\*)/.test(text) && !/^[\s{}()[\];,)]+$/.test(text));
}

describe('FF-17: DRY — sem blocos de código copiados', () => {
  it(`nenhum trecho de ${WINDOW} linhas significativas se repete em outro arquivo de produção`, () => {
    const seen = new Map<string, string>();
    const duplicates = new Set<string>();
    for (const file of productionSources()) {
      const lines = meaningfulLines(file.content);
      for (let start = 0; start + WINDOW <= lines.length; start++) {
        const key = lines.slice(start, start + WINDOW).map((entry) => entry.text).join('\n');
        const first = seen.get(key);
        if (first === undefined) {
          seen.set(key, file.rel);
        } else if (first !== file.rel) {
          duplicates.add([first, file.rel].sort().join(' <-> '));
        }
      }
    }
    expectWithinBaseline('duplicates', [...duplicates]);
  });
});

/** Cores do docs/system-design.md (e as que o app já usa de propósito). */
const PALETTE = new Set(['#181a1f', '#1b1d23', '#1e2026', '#22252d', '#1f2229', '#16181d', '#14161b', '#1a1c22', '#44475a']);

/** Cores de código (tema Dracula) e de ícones de linguagem: são do conteúdo, não da interface. */
const CODE_COLOR_FILES = /(DraculaCodeBlock|LanguageFileIcon|ChatMarkdownRenderer|ChatInlineChips)\.tsx$/;

describe('FF-18: paleta fechada do system design', () => {
  it('cores #hex do renderer vêm só da paleta', () => {
    const unknown = productionSources()
      .filter((file) => file.rel.includes('/renderer/') && file.rel.endsWith('.tsx') && !CODE_COLOR_FILES.test(file.rel))
      .flatMap((file) => [...file.content.matchAll(/\[#([0-9a-fA-F]{6})\]/g)].map((match) => `${file.rel} #${match[1]?.toLowerCase()}`))
      .filter((entry) => !PALETTE.has(entry.split(' ')[1] ?? ''));
    expectWithinBaseline('palette', unknown);
    expect(PALETTE.size).toBeGreaterThan(0);
  });
});

describe('FF-116: um leitor só do `git worktree list`', () => {
  it('quem precisa das worktrees usa `shared/worktreeList`', () => {
    const readers = productionSources().filter((file) => /'worktree',\s*'list'/.test(file.content)).map((file) => file.rel);
    expect(readers).toEqual(['packages/desktop-shell/src/main/shared/worktreeList.ts']);
  });
});
