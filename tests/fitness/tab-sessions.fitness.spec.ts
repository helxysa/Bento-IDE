import { describe, expect, it } from 'vitest';
import { productionSources } from './fitness-sources';

const sources = productionSources().filter((file) => !/\.spec\.tsx?$/.test(file.rel));

describe('FF-117: sessão de terminal é da aba certa e não sobra sem aba (R20)', () => {
  it('no tmux, o nome vai com `=`: sem ele, `<aba>` acha a `<aba>_claude` e o terminal comum mostra o Claude', () => {
    // As telas do Theia (`src/browser`) só pedem nomes com `_claude` ou `_cmd<n>`, que vieram da lista de sessões.
    const loose = sources
      .filter((file) => !file.rel.includes('/src/browser/'))
      .flatMap((file) => [...file.content.matchAll(/'(?:has|kill|attach)-session', '-t', (?!`=)[^\],)]+/g)].map((match) => `${file.rel}: ${match[0]}`));
    expect(loose).toEqual([]);
  });

  it('quem abre o Claude ou um terminal de comando usa `openTabSessions`: a aba pode fechar no meio', () => {
    const openers = sources.flatMap((file) =>
      [...file.content.matchAll(/new (ClaudeTerminalLauncher|CommandMirror|CommandRerun)\(\{[\s\S]*?\n {2}\}\);/g)].map((match) => ({
        name: match[1],
        guarded: match[0].includes('openTabSessions(deps.terminalGateway, deps.taskTabRepo)')
      }))
    );
    expect(openers.sort((left, right) => String(left.name).localeCompare(String(right.name)))).toEqual([
      { name: 'ClaudeTerminalLauncher', guarded: true },
      { name: 'CommandMirror', guarded: true },
      { name: 'CommandRerun', guarded: true }
    ]);
  });
});
