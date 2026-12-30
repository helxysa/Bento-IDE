import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (file: string): string => fs.readFileSync(path.join(root, 'packages/desktop-shell/src/main', file), 'utf-8');

describe('FF-82: extensões do Claude em todas as abas, sem tocar na ~/.claude (R81)', () => {
  it('a escrita só existe nas contas do Bento; a pasta da pessoa só é lida', () => {
    const inventory = read('features/claude-tools/infrastructure/ClaudeToolsInventoryAdapter.ts');
    expect(inventory).not.toMatch(/writeFile|writeJsonAtomically|symlink|unlink|\brm\(/);
    expect(read('features/claude-tools/infrastructure/AccountToolsProjectionAdapter.ts')).toContain('isInside(this.accountsRoot, configDir)');
  });

  it('o launcher leva as extensões ao abrir e a passada liga com o app', () => {
    expect(read('features/task-tabs/infrastructure/ClaudeTerminalLauncher.ts')).toContain('this.prepareTools(tab, configDir)');
    expect(read('bootstrap/MainContainer.ts')).toContain('this.claudeTools.start()');
  });
});
