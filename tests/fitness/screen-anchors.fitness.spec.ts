import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT } from './fitness-helpers';
import { expectWithinBaseline } from './ratchet';

const BASELINE = path.join(__dirname, 'baselines/screen-anchors.json');
const SOURCES = ['packages/desktop-shell/src/renderer', 'packages/ide-workbench/bento-theia-extension/src'].flatMap((dir) =>
  collectFiles(path.join(REPO_ROOT, dir), ['.ts', '.tsx'])
);
/** Atributo com texto fixo, ou o começo fixo de um template (até o primeiro `${`). */
const ANCHOR = /\b(data-testid|aria-label|testId)=(?:"([^"]*)"|\{\s*'([^']*)'|\{\s*`([^`$]*))/g;

const read = (file: string): string => fs.readFileSync(file, 'utf8');

/** `testId="x"` vira `data-testid` no componente: é o mesmo nome na tela. */
function anchorsOf(content: string): string[] {
  return [...content.matchAll(ANCHOR)].flatMap((match) => {
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    return value ? [`${match[1] === 'aria-label' ? 'aria-label' : 'testid'}:${value}`] : [];
  });
}

const current = [...new Set(SOURCES.flatMap((file) => anchorsOf(read(file))))].sort();

describe('FF-89: nada que hoje é encontrado na tela some', () => {
  it('todo data-testid e aria-label gravado continua no código', () => {
    if (process.env.FITNESS_UPDATE_BASELINE === '1') {
      fs.writeFileSync(BASELINE, `${JSON.stringify(current, null, 2)}\n`);
    }
    const saved = JSON.parse(read(BASELINE)) as string[];
    expect(saved.length).toBeGreaterThan(50);
    expect(saved.filter((anchor) => !current.includes(anchor))).toEqual([]);
  });

  it('todo getByTestId do e2e existe no código (a lista de exceções só diminui)', () => {
    const ids = current.filter((anchor) => anchor.startsWith('testid:')).map((anchor) => anchor.slice('testid:'.length));
    const wanted = collectFiles(path.join(REPO_ROOT, 'tests/e2e'), ['.ts'], false).flatMap((file) =>
      [...read(file).matchAll(/getByTestId\(\s*(?:'([^']+)'|`([^`$]+))/g)].map((match) => match[1] ?? match[2] ?? '')
    );
    const missing = wanted.filter((id) => !ids.some((known) => known === id || (known.endsWith('-') && id.startsWith(known))));
    expectWithinBaseline('e2e-anchors', missing);
  });
});
