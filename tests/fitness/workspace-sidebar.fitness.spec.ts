import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(__dirname, '../../packages/desktop-shell/src');
const read = (file: string) => fs.readFileSync(path.join(SRC, file), 'utf-8');

describe('FF-85: lateral de Workspaces no lugar do modal (R89)', () => {
  it('não há modal nem botão Agentes', () => {
    for (const gone of ['renderer/features/agents/components/AgentsCenterModal.tsx', 'renderer/features/task-tabs/components/AgentsButton.tsx']) {
      expect(fs.existsSync(path.join(SRC, gone))).toBe(false);
    }
  });

  it('a lateral recua a view nativa, e recarregar o shell zera o recuo', () => {
    expect(read('renderer/features/agents/hooks/useSidebar.ts')).toMatch(/setLeftInset\(shown \?/);
    expect(read('main/features/task-tabs/infrastructure/LruWebContentsViewPool.ts')).toMatch(/this\.covered = false;[\s\S]{0,80}this\.leftInsetPx = 0;/);
  });

  it('cada botão de linha tem 32px de altura, e a seta 32px de largura', () => {
    const files = ['SidebarWorkspace.tsx', 'SidebarProject.tsx', 'SidebarTabRow.tsx', 'WorkspaceSidebar.tsx'];
    const source = files.map((file) => read(`renderer/features/agents/components/${file}`)).join('\n');
    for (const testId of ['sidebar-expand-', 'sidebar-workspace-', 'sidebar-project-', 'sidebar-tab-', 'sidebar-new-tab-', 'sidebar-show-all']) {
      // O `className` do mesmo <button> que leva o test id.
      const button = source.split('<button').find((part) => part.includes(testId)) ?? '';
      expect(button.match(/className=\{?[`"]([^`"]*)/)?.[1] ?? '', testId).toMatch(/(^| )h-8( |$)/);
    }
    expect(source.split('<button').find((part) => part.includes('sidebar-expand-'))).toMatch(/ w-8 /);
  });

  it('a linha da aba mostra a tag e não tem bolinha de sessão (R62)', () => {
    const row = read('renderer/features/agents/components/SidebarTabRow.tsx');
    expect(row).toContain('TabTagLabel');
    expect(row).not.toContain('emerald');
  });
});
