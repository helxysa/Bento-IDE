import { describe, expect, it } from 'vitest';
import { competingBrowserDenials } from '../../packages/core-domain/src/features/tools-settings';
import { DEFAULT_TOOLS_SETTINGS } from '../../packages/core-domain/src/features/tools-settings/domain/ToolsSettings';
import { parseEnviron } from '../../packages/desktop-shell/src/main/features/resources/infrastructure/procReader';
import { productionSources } from './fitness-sources';

const sources = productionSources();

describe('FF-86: servidor solto só é desligado com a confirmação da pessoa (R90)', () => {
  it('do ambiente de um processo saem só a marca do tmux e da aba, num leitor só', () => {
    expect(sources.filter((file) => /\/environ['`]/.test(file.content)).map((file) => file.rel.split('/').pop())).toEqual(['procReader.ts']);
    expect(Object.keys(parseEnviron('PORT=1\0TOKEN=x\0BENTO_TAB_SESSION=a\0'))).toEqual(['tmux', 'tabSession']);
  });

  it('quem encerra processo solto é só o desligamento pelo ticket do que foi mostrado', () => {
    const users = sources.filter((file) => /new ProcProcessStopAdapter\(/.test(file.content)).map((file) => file.rel.split('/').pop());
    expect(users).toEqual(['buildRunningLeftovers.ts']);
    expect(sources.find((file) => file.rel.endsWith('buildRunningLeftovers.ts'))?.content).toContain('new StopTabLeftoversUseCase(tickets, new ProcProcessStopAdapter()');
  });
});

describe('FF-87: navegador concorrente negado também na subida (R91)', () => {
  it('bloqueado, o playwright é negado por nome e os do Bento nunca', () => {
    const names = competingBrowserDenials({ ...DEFAULT_TOOLS_SETTINGS, blockCompetingBrowsers: true }).map((denial) => denial.serverName);
    expect(names).toContain('playwright');
    expect(names.filter((name) => name.startsWith('bento'))).toEqual([]);
  });
});
