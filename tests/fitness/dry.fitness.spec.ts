import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT, toRelativeRepoPath } from './fitness-helpers';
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

/** Cores do docs/system-design.md: no renderer só entram pelo nome (`@theme` do styles.css). */
const PALETTE = ['#0c0d0f', '#101113', '#151619', '#1a1b1f', '#222327', '#44475a'];
/** Cinzas azulados de antes do tema escuro: não voltam. */
const OLD_COLORS = /#(181a1f|1b1d23|1e2026|22252d|22252c|1f2229|1a1c22|16181d|14161b|272a33|2b2d33|2f333e|252831|2b303c|23262f)\b/gi;

/** Cores de código (tema Dracula) e de ícones de linguagem: são do conteúdo, não da interface. */
const CODE_COLOR_FILES = /(DraculaCodeBlock|LanguageFileIcon|ChatMarkdownRenderer|ChatInlineChips)\.tsx$/;

describe('FF-18: paleta fechada do system design', () => {
  it('o renderer não escreve cor #hex: usa o nome do tema', () => {
    const hex = productionSources()
      .filter((file) => file.rel.includes('/renderer/') && file.rel.endsWith('.tsx') && !CODE_COLOR_FILES.test(file.rel))
      .flatMap((file) => [...file.content.matchAll(/\[#([0-9a-fA-F]{6})\]/g)].map((match) => `${file.rel} #${match[1]?.toLowerCase()}`));
    expectWithinBaseline('palette', hex);
  });

  it('o tema declara as cores da paleta', () => {
    const styles = fs.readFileSync(path.join(REPO_ROOT, 'packages/desktop-shell/src/renderer/styles.css'), 'utf-8');
    const declared = [...styles.matchAll(/--color-(?:fundo|barra|cartao|controle|linha):\s*(#[0-9a-f]{6})/g)].map((match) => match[1]);
    expect(declared).toEqual(PALETTE.slice(0, 5));
  });

  it('nenhuma cor antiga sobra no app nem na extensão', () => {
    const roots = ['packages/desktop-shell/src', 'packages/ide-workbench/bento-theia-extension/src'];
    const old = roots
      .flatMap((root) => collectFiles(path.join(REPO_ROOT, root), ['.ts', '.tsx', '.css', '.html'], false))
      .flatMap((file) => [...fs.readFileSync(file, 'utf-8').matchAll(OLD_COLORS)].map((match) => `${toRelativeRepoPath(file)} ${match[0]}`));
    expect(old).toEqual([]);
  });
});

describe('FF-116: um leitor só do `git worktree list`', () => {
  it('quem precisa das worktrees usa `shared/worktreeList`', () => {
    const readers = productionSources().filter((file) => /'worktree',\s*'list'/.test(file.content)).map((file) => file.rel);
    expect(readers).toEqual(['packages/desktop-shell/src/main/shared/worktreeList.ts']);
  });
});
