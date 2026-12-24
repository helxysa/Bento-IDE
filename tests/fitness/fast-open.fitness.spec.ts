import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './fitness-helpers';

const read = (rel: string): string => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

const TASK_TABS_INFRA = 'packages/desktop-shell/src/main/features/task-tabs/infrastructure';
const REMOVED_THEIA_AI = ['@theia/ai-anthropic', '@theia/ai-chat', '@theia/ai-chat-ui', '@theia/ai-claude-code'];

describe('FF-45: abrir o app e trocar de workspace rápido (R67)', () => {
  it('Theia sem os pacotes de chat de IA; fica o ai-core (o plugin-ext usa a API vscode.lm)', () => {
    const pkg = JSON.parse(read('packages/ide-workbench/app-browser/package.json')) as { dependencies: Record<string, string> };
    expect(REMOVED_THEIA_AI.filter((name) => name in pkg.dependencies)).toEqual([]);
    expect(pkg.dependencies['@theia/ai-core']).toBeDefined();
  });

  it('Theia sobe junto com o app, em porta preferida gravada (sorteada só se ocupada)', () => {
    expect(read('packages/desktop-shell/src/main/bootstrap/MainContainer.ts')).toMatch(/attachWindow\([^)]*\): void \{\s*startTheiaEarly\(/);
    const manager = read(`${TASK_TABS_INFRA}/TheiaBackendProcessManager.ts`);
    expect(manager).toMatch(/await pickTheiaPort\(this\.files\.portFile\)/);
    expect(manager).not.toMatch(/findFreePort\(/);
    expect(read('packages/desktop-shell/src/main/bootstrap/buildTheiaWarmup.ts')).toMatch(/resolveEnvOrConfigFile\('BENTO_THEIA_PORT_PATH', 'theia-port\.json'\)/);
  });

  it('pré-carga de view: no máximo 1 por vez e nunca com memória apertada', () => {
    const pool = read(`${TASK_TABS_INFRA}/LruWebContentsViewPool.ts`);
    expect(pool).toMatch(/pending\?\.webContents\.isLoading\(\)/);
    expect(pool).toMatch(/if \(this\.preloadedTabId && this\.preloadedTabId !== tabId\) \{\s*this\.destroyView\(this\.preloadedTabId\)/);
    expect(read('packages/desktop-shell/src/main/bootstrap/buildTheiaWarmup.ts')).toMatch(
      /memoryAllowsPreload: \(\) => viewLimitForAvailableMemory\(os\.freemem\(\)\) === DEFAULT_MAX_ACTIVE_VIEWS/
    );
  });

  it('com a porta fixa, o Theia nunca restaura o layout guardado (o painel do Claude é do Bento)', () => {
    const module = read('packages/ide-workbench/bento-theia-extension/src/browser/bento-frontend-module.ts');
    expect(module).toContain('rebind(ShellLayoutRestorer).to(BentoShellLayoutRestorer)');
    const restorer = read('packages/ide-workbench/bento-theia-extension/src/browser/BentoShellLayoutRestorer.ts');
    expect(restorer).toMatch(/restoreLayout\([^)]*\): Promise<boolean> \{\s*return false;/);
  });

  it('o painel do CLI vai para a aba que pediu, nunca para a que estiver à vista', () => {
    const ipc = read('packages/desktop-shell/src/main/features/task-tabs/ipc/TaskTabIpcController.ts');
    expect(ipc.match(/setClaudeTerminal\(\{ tabId: parsed\.tab\.tabId,/g)).toHaveLength(2);
    expect(read(`${TASK_TABS_INFRA}/LruWebContentsViewPool.ts`)).toContain('request.tabId ? this.views.get(request.tabId) : this.activeView()');
  });

  it('tabs.json e registry.json ficam em memória e são relidos só quando mudam no disco', () => {
    for (const rel of [
      `${TASK_TABS_INFRA}/JsonFileTaskTabRepository.ts`,
      'packages/desktop-shell/src/main/features/workspaces/infrastructure/JsonFileWorkspaceRepository.ts'
    ]) {
      const source = read(rel);
      expect(source, rel).toMatch(/new MtimeCachedJsonFile\(/);
      expect(source, rel).not.toMatch(/fs\.readFile|writeJsonAtomically/);
    }
  });
});
