import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './fitness-helpers';
import { productionSources } from './fitness-sources';

const ADAPTER = 'packages/desktop-shell/src/main/features/worktree-compose/infrastructure/DockerComposeCliAdapter.ts';
const ENV = 'packages/desktop-shell/src/main/features/worktree-compose/infrastructure/WorktreeComposeEnvAdapter.ts';
const PLAN = 'packages/core-domain/src/features/resources/domain/WorktreeCompose.ts';

const read = (rel: string): string => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

describe('FF-44: compose compartilhado entre worktrees (R69)', () => {
  it('o compose só lê a configuração: lista fechada de version e config, sem shell', () => {
    const content = read(ADAPTER);
    const list = /COMPOSE_COMMANDS[^=]*=\s*\[([\s\S]*?)\n\];/.exec(content)?.[1] ?? '';
    const commands = [...list.matchAll(/\[([^\]]*)\]/g)].map((match) => [...(match[1] ?? '').matchAll(/'([^']+)'/g)].map((part) => part[1]).join(' '));
    expect(commands).toEqual(['compose version --short', 'compose config --format json', 'compose config --quiet']);
    expect(content).not.toMatch(/shell:\s*true|(?<!\.)\bexec\(|execSync|'(?:up|down|run|rm|stop|start|exec|pull|build)'/);
    expect(content).toMatch(/!key\.startsWith\('COMPOSE_'\)/);
  });

  it('COMPOSE_PROJECT_NAME e COMPOSE_FILE só saem do adaptador do compose da aba', () => {
    const setters = productionSources()
      .filter((file) => !/\.spec\.tsx?$/.test(file.rel) && /COMPOSE_(?:PROJECT_NAME|FILE):/.test(file.content))
      .map((file) => file.rel);
    expect(setters).toEqual([ENV]);
  });

  it('só divide quando o projeto não se nomeia; o app original falha alto se chamado na worktree', () => {
    const plan = read(PLAN);
    expect(plan).toMatch(/worktree\.name !== input\.worktreeDefaultName/);
    expect(plan).toMatch(/pull_policy: never/);
    expect(read(ENV)).toMatch(/OVERRIDE_FILES/);
    expect(read(ENV)).toMatch(/await this\.compose\.check\(/);
  });
});
