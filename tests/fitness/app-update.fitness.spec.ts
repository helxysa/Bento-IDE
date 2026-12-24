import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './fitness-helpers';
import { productionSources } from './fitness-sources';

const SHELL = 'packages/desktop-shell/src';

function read(rel: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, SHELL, rel), 'utf-8');
}

/** Corpo de um método (do nome até a primeira chave fechada na margem do método). */
function methodBody(source: string, name: string): string {
  const start = source.indexOf(`public ${name}(`);
  return start < 0 ? '' : source.slice(start, source.indexOf('\n  }\n', start));
}

describe('FF-76: aviso de versão nova e reiniciar sem perder nada (R75)', () => {
  it('reiniciar instala, encerra sem matar o tmux, reabre pelo AppImage e sai, nessa ordem', () => {
    const restart = methodBody(read('main/features/app-release/infrastructure/ElectronAppRestartAdapter.ts'), 'restart');
    const order = ['installPending()', 'shutdown()', 'relaunch(', 'exit(0)'].map((step) => restart.indexOf(step));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(read('main/features/app-release/infrastructure/ElectronAppRestartAdapter.ts')).toContain("env['APPIMAGE']");
    const shutdown = methodBody(read('main/bootstrap/MainContainer.ts'), 'shutdown');
    expect(shutdown).not.toMatch(/kill-server|killServer|killSession|killAll(?!Now)/);
  });

  it('só o "Reiniciar agora" reabre o app (guardando o lugar antes); nada de quitAndInstall', () => {
    const sources = productionSources().filter((file) => file.rel.startsWith(SHELL));
    const relaunchers = sources.filter((file) => /\bapp\.relaunch\(/.test(file.content)).map((file) => file.rel);
    expect(relaunchers).toEqual([`${SHELL}/main/bootstrap/buildAppUpdate.ts`]);
    expect(sources.filter((file) => /quitAndInstall\(/.test(file.content)).map((file) => file.rel)).toEqual([]);
  });

  it('a tela manda só o id da aba; workspace e projeto vêm do registro', () => {
    const ipc = read('main/features/app-release/ipc/AppUpdateIpcController.ts');
    expect(ipc).toMatch(/z\.object\(\{ tabId: [^}]+\}\)\.strict\(\)/);
    expect(read('preload/appUpdateBridge.ts')).toContain('{ tabId }');
  });

  it('o chip está na barra da janela da IDE e da tela de Workspaces', () => {
    expect(read('renderer/features/task-tabs/components/WorkspaceTopChrome.tsx')).toContain('<AppUpdateNotice');
    expect(read('renderer/features/workspaces/components/WorkspacesOverviewPage.tsx')).toContain('<AppUpdateNotice');
  });

  it('Claude de outra versão: ferramenta desconhecida pede para reiniciar e o Claude vivo ganha marca de abertura', () => {
    expect(read('main/features/ide-mcp/application/McpProtocol.ts')).toContain('reinicie o Bento para usar');
    expect(read('main/features/task-tabs/infrastructure/ClaudeTerminalLauncher.ts')).toContain('trackClaudeLaunch(this.deps.launches');
  });
});
