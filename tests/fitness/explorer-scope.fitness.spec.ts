import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './fitness-helpers';

const EXTENSION = 'packages/ide-workbench/bento-theia-extension/src/browser';
const CONTROLLER = 'packages/desktop-shell/src/main/features/task-tabs/ipc/ExplorerScopeIpcController.ts';

const read = (rel: string): string => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

describe('FF-81: explorador da pasta mãe só com as pastas da aba (R80)', () => {
  it('o filtro do Bento substitui o do Theia', () => {
    expect(read(`${EXTENSION}/bento-frontend-module.ts`)).toContain('rebind(FileNavigatorFilter).to(BentoNavigatorFilter)');
  });

  it('é só a tela: a aba vem do remetente e nada é escrito no projeto', () => {
    const controller = read(CONTROLLER);
    expect(controller).toContain('this.scopeOf(event.sender.id)');
    expect(controller).not.toMatch(/node:fs|writeFile|files\.exclude/);
  });
});
