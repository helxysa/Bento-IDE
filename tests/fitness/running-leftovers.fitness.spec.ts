import { describe, expect, it } from 'vitest';
import { recipeOf } from '../../packages/core-domain/src/features/resources/domain/RelaunchRecipe';
import { competingBrowserDenials } from '../../packages/core-domain/src/features/tools-settings';
import { DEFAULT_TOOLS_SETTINGS } from '../../packages/core-domain/src/features/tools-settings/domain/ToolsSettings';
import { parseEnviron } from '../../packages/desktop-shell/src/main/features/resources/infrastructure/procReader';
import { productionSources } from './fitness-sources';

const sources = productionSources();

describe('FF-86: servidor solto só é desligado com a confirmação da pessoa (R90)', () => {
  it('do ambiente de um processo saem só a marca do tmux, a da aba e a porta, num leitor só', () => {
    expect(sources.filter((file) => /\/environ['`]/.test(file.content)).map((file) => file.rel.split('/').pop())).toEqual(['procReader.ts']);
    expect(Object.keys(parseEnviron('PORT=1\0TOKEN=x\0BENTO_TAB_SESSION=a\0'))).toEqual(['tmux', 'tabSession', 'port']);
  });

  it('quem encerra processo solto é só o desligamento pelo ticket do que foi mostrado', () => {
    const users = (pattern: RegExp) => sources.filter((file) => pattern.test(file.content)).map((file) => file.rel.split('/').pop()).sort();
    // Quem encerra nasce na composição das sessões (um por sistema) e só o desligamento o pega de lá.
    expect(users(/new ProcProcessStopAdapter\(|= createWindowsOpenPrograms\(/)).toEqual(['sessionSystem.ts']);
    expect(users(/\bprocessStop\b/)).toEqual(['buildRunningLeftovers.ts', 'sessionSystem.ts']);
    const wiring = sources.find((file) => file.rel.endsWith('buildRunningLeftovers.ts'))?.content ?? '';
    // O adaptador só entra nos dois desligamentos por ticket: o do fechamento e o do painel.
    expect(wiring.match(/\bstopAdapter[,)]/g)).toHaveLength(2);
    expect(wiring).toContain('new StopTabLeftoversUseCase(tickets, stopAdapter,');
    expect(wiring).toContain('new StopTabLeftoversUseCase(panelTickets, stopAdapter)');
  });
});

describe('FF-87: navegador concorrente negado também na subida (R91)', () => {
  it('bloqueado, o playwright é negado por nome e os do Bento nunca', () => {
    const names = competingBrowserDenials({ ...DEFAULT_TOOLS_SETTINGS, blockCompetingBrowsers: true }).map((denial) => denial.serverName);
    expect(names).toContain('playwright');
    expect(names.filter((name) => name.startsWith('bento'))).toEqual([]);
  });
});

describe('FF-88: receita para religar não guarda segredo nem sai do processo principal (R92)', () => {
  it('a linha de comando não está no contrato da tela e o arquivo é gravado 0600', () => {
    const panel = sources.find((file) => file.rel.endsWith('ListServersUseCase.ts'))?.content ?? '';
    const dto = panel.slice(panel.indexOf('export interface ServerDto'), panel.indexOf('export interface ServersDto'));
    expect(dto).toContain('canStart');
    expect(dto).not.toMatch(/argv|launch|recipe/);
    expect(sources.find((file) => file.rel.endsWith('ServerStores.ts'))?.content).toContain('writeJsonAtomically');
    const result = recipeOf(
      { argv: ['node', 's.js', '--token=x'], executable: '/usr/bin/node', folder: '/p', port: null },
      { tabSession: 'bento_a', name: 'node', ports: [1], secrets: [] }
    );
    expect(result).not.toHaveProperty('recipe');
  });
});
