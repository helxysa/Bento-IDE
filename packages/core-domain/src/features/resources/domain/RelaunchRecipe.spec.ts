import { describe, expect, it } from 'vitest';
import { recipeOf, type LaunchInfo } from './RelaunchRecipe';

const launch = (argv: string[], changes: Partial<LaunchInfo> = {}): LaunchInfo => ({
  argv,
  executable: '/home/u/.nvm/versions/node/v24/bin/node',
  folder: '/p/backend',
  port: 3333,
  ...changes
});
const make = (argv: string[], changes: Partial<LaunchInfo> = {}, secrets: string[] = []) =>
  recipeOf(launch(argv, changes), { tabSession: 'bento_a', ports: [3333], name: 'node', secrets });

describe('receita para religar um servidor', () => {
  it('guarda argumentos, pasta, porta e a pasta do node (nvm)', () => {
    expect(make(['node', 'server.js', '', ''])).toMatchObject({
      recipe: { argv: ['node', 'server.js'], folder: '/p/backend', port: 3333, ports: [3333], nodeDir: '/home/u/.nvm/versions/node/v24/bin', tabSession: 'bento_a' }
    });
    expect(make(['python3', '-m', 'http.server'], { executable: '/usr/bin/python3.12' })).toMatchObject({ recipe: { nodeDir: null } });
  });

  it('npm reescreve a própria linha: volta a ser palavras', () => {
    expect(make(['npm run dev', '', ''])).toMatchObject({ recipe: { argv: ['npm', 'run', 'dev'] } });
    expect(make(['pnpm dev --port=3000'])).toMatchObject({ recipe: { argv: ['pnpm', 'dev', '--port=3000'] } });
  });

  it('outro programa que reescreve a linha, ou sem linha, não religa e diz o motivo', () => {
    expect(make(['puma 6.4 (tcp://0.0.0.0:3000)'])).toEqual({ reason: 'o programa reescreve a própria linha de comando' });
    expect(make([''])).toEqual({ reason: 'não deu para ler o comando' });
  });

  it('sem saber a pasta em que roda, não religa e diz o motivo', () => {
    expect(make(['node', 'server.js'], { folder: '' })).toEqual({ reason: 'não dá para saber em que pasta ele roda' });
  });

  it('o id é o mesmo para a mesma pasta e portas', () => {
    const one = make(['node', 'a.js']);
    const other = make(['node', 'b.js']);
    expect('recipe' in one && 'recipe' in other && one.recipe.id === other.recipe.id).toBe(true);
    expect('recipe' in one && one.recipe.id).toMatch(/^[0-9a-f]{8}$/);
  });

  it.each([
    [['node', 's.js', '--token=abc']],
    [['node', 's.js', '--api-key', 'abc']],
    [['sh', '-c', 'DB_PASSWORD=x node s.js']],
    [['sh', '-c', 'node s.js --client-secret abc']],
    [['node', 's.js', 'postgres://user:pw@localhost/db']],
    [['curl-proxy', '-H', 'Authorization: Bearer abcdef']],
    [['node', 's.js', 'eyJhbGciOiJIUzI1.eyJzdWIiOiIx.abcdefgh']],
    [['redis-server', '--requirepass', 'hunter2']],
    [['node', 's.js', 'redis://:hunter2@localhost:6379']],
    [['node', 's.js', '--pass', 'hunter2']],
    [['node', 's.js', 'https://ghp_abc123@github.com/o/r.git']],
    [['sh', '-c', 'PGPASS=hunter2 node s.js']]
  ])('não guarda comando com cara de segredo: %j', (argv) => {
    expect(make(argv)).toEqual({ reason: 'o comando tem senha ou token' });
  });

  it('não guarda o comando que contém um valor de segredos.env', () => {
    expect(make(['node', 's.js', '--x', 'hunter2'], {}, ['hunter2'])).toEqual({ reason: 'o comando tem senha ou token' });
    expect(make(['node', 'keep.js', '--verbose'], {}, [''])).toHaveProperty('recipe');
  });
});
