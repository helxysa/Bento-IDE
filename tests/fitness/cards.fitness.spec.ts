import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './fitness-helpers';

const EXTENSION = 'packages/ide-workbench/bento-theia-extension/src/browser';
const read = (file: string) => fs.readFileSync(path.join(REPO_ROOT, EXTENSION, file), 'utf-8');

describe('FF-90: cartões só mudam o visual (R94)', () => {
  it('sem sombra, desfoque ou transição (custo de desenho a cada quadro)', () => {
    expect(read('style/bento-cards.css')).not.toMatch(/\b(box-shadow|backdrop-filter|transition)\s*:/);
  });

  it('o estilo está ligado e a folga é aplicada pela contribuição', () => {
    const module = read('bento-frontend-module.ts');
    expect(module).toContain('style/bento-cards.css');
    expect(module).toContain('BentoCardsContribution');
  });
});
