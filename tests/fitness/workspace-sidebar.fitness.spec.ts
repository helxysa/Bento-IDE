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
});
