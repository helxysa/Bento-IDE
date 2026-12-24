import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectFiles, REPO_ROOT } from './fitness-helpers';

const SHELL_DIR = path.join(REPO_ROOT, 'packages/desktop-shell');
const CATALOG_DIR = path.join(SHELL_DIR, 'resources/skills');
const FEATURE_DIR = path.join(SHELL_DIR, 'src/main/features/project-skills');
const read = (file: string): string => fs.readFileSync(file, 'utf8');

interface CatalogEntry {
  readonly name: string;
  readonly version: number;
  readonly summary: string;
}

const catalog = (): CatalogEntry[] => (JSON.parse(read(path.join(CATALOG_DIR, 'catalog.json'))) as { skills: CatalogEntry[] }).skills;

describe('FF-73: skills do Bento instaláveis por projeto (R74)', () => {
  it('o catálogo tem bento-abas e cada entrada tem a pasta com SKILL.md do mesmo nome, curto', () => {
    const entries = catalog();
    expect(entries.map((entry) => entry.name)).toContain('bento-abas');
    for (const entry of entries) {
      expect(entry.name).toMatch(/^bento-[a-z0-9-]+$/);
      expect(entry.version).toBeGreaterThan(0);
      const skill = read(path.join(CATALOG_DIR, entry.name, 'SKILL.md'));
      expect(skill, entry.name).toMatch(new RegExp(`^---\\nname: ${entry.name}\\ndescription: .+\\n---\\n`));
      expect(skill.split('\n').length, entry.name).toBeLessThanOrEqual(60);
    }
  });

  it('bento-abas cita as duas ferramentas e só usa parâmetros que o open_tab/create_worktree aceitam', () => {
    const skill = read(path.join(CATALOG_DIR, 'bento-abas/SKILL.md'));
    expect(skill).toContain('open_tab');
    expect(skill).toContain('create_worktree');
    expect(skill).toContain('new_worktree');
    const tools = read(path.join(SHELL_DIR, 'src/main/features/ide-mcp/application/tools/TabTools.ts'));
    const params = [...skill.matchAll(/"([a-z_]+)":/g)].map((match) => match[1] ?? '');
    expect(params.length).toBeGreaterThan(0);
    for (const param of new Set(params)) {
      expect(tools, `parâmetro ${param}`).toMatch(new RegExp(`\\b${param}[:?]`));
    }
  });

  it('o catálogo vai empacotado fora do app.asar (extraResources) e o main resolve o mesmo caminho', () => {
    expect(read(path.join(SHELL_DIR, 'electron-builder.yml'))).toMatch(/- from: resources\/skills\n\s+to: skills\n/);
    expect(read(path.join(SHELL_DIR, 'src/main/bootstrap/bentoPaths.ts'))).toContain(`path.join(process.resourcesPath, 'skills')`);
  });

  it('instalar escreve só em .claude/skills/<bento-...>, com nome conferido, e deixa fora do git', () => {
    const adapter = read(path.join(FEATURE_DIR, 'infrastructure/FsProjectSkillsAdapter.ts'));
    expect(adapter).toContain(`path.join(root, '.claude', 'skills', name)`);
    expect(adapter).toContain('isBentoSkillName(name)');
    expect(adapter).toContain('assertInsideProject');
    expect(adapter).toContain('addExcludeEntries');
    expect(read(path.join(REPO_ROOT, 'packages/core-domain/src/features/project-skills/domain/ProjectSkill.ts'))).toContain('BENTO_SKILL_NAME = /^bento-');
  });

  it('a tela manda só o id da aba e o nome da skill: nada de caminho no IPC', () => {
    const ipc = read(path.join(FEATURE_DIR, 'ipc/ProjectSkillsIpcController.ts'));
    expect(ipc).toContain('.regex(BENTO_SKILL_NAME)');
    expect(ipc).not.toMatch(/\b(directory|path|folder)\s*:/);
    expect(ipc).not.toMatch(/from '\.\.\/infrastructure/);
  });

  it('sem --plugin-dir: a skill não pode aparecer duas vezes', () => {
    expect(fs.existsSync(path.join(SHELL_DIR, 'resources/claude-plugin'))).toBe(false);
    const sources = ['packages/desktop-shell/src', 'packages/core-domain/src'].flatMap((dir) => collectFiles(path.join(REPO_ROOT, dir), ['.ts', '.tsx']));
    expect(sources.filter((file) => read(file).includes('--plugin-dir'))).toEqual([]);
  });
});
