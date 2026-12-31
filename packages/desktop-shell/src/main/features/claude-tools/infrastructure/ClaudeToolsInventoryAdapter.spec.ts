import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { windowsOnly } from '@bento/test-support';
import { AccountToolsProjectionAdapter } from './AccountToolsProjectionAdapter';
import { ClaudeToolsInventoryAdapter } from './ClaudeToolsInventoryAdapter';

let base: string;
const at = (...parts: string[]): string => path.join(base, ...parts);

async function json(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value));
}
const read = async (file: string) => JSON.parse(await fs.readFile(file, 'utf-8')) as Record<string, never>;
const skill = (dir: string): Promise<void> => json(path.join(dir, 'SKILL.md'), 'x');

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-tools-'));
  const project = at('proj');
  await json(at('user', 'plugins', 'installed_plugins.json'), {
    plugins: {
      'super@m': [{ scope: 'user', version: '2' }],
      'local@m': [{ scope: 'project', projectPath: project, version: '1' }],
      'other@m': [{ scope: 'project', projectPath: '/outro', version: '1' }]
    }
  });
  await json(at('user', 'settings.json'), { enabledPlugins: { 'super@m': true } });
  await json(at('user.json'), { mcpServers: { gitlab: { command: 'gl' }, 'bento-ide': {} }, projects: { [project]: { mcpServers: { serena: { command: 's' } }, enabledMcpjsonServers: ['docs'] } } });
  await json(at('proj', '.claude', 'settings.json'), { enabledPlugins: { 'local@m': true } });
  await json(at('proj', '.mcp.json'), { mcpServers: { docs: { command: 'd' }, naoAprovado: { command: 'n' } } });
  await skill(at('user', 'skills', 'handoff'));
  await fs.mkdir(at('accounts', 'a'), { recursive: true });
  await fs.mkdir(at('wt'), { recursive: true });
});

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true, maxRetries: 5 });
});

const inventory = (): ClaudeToolsInventoryAdapter =>
  new ClaudeToolsInventoryAdapter({
    userDir: at('user'),
    userJson: at('user.json'),
    accountDirs: async () => [at('accounts', 'a')],
    projectOf: async () => at('proj')
  });

describe('o que a pessoa e o projeto têm instalado', () => {
  it('junta usuário e projeto, na worktree também, sem o que é de outro projeto nem não aprovado', async () => {
    const found = await inventory().read({ workspaceDirectory: at('wt'), configDir: at('accounts', 'a') });
    expect(found.plugins.map((plugin) => [plugin.id, plugin.enabled])).toEqual([['super@m', true], ['local@m', true]]);
    expect(found.skills.map((item) => item.name)).toEqual(['handoff']);
    expect(found.mcps.map((mcp) => mcp.name).sort()).toEqual(['docs', 'gitlab', 'serena']);
  });

  windowsOnly('o Claude do Windows escreve a mesma pasta de dois jeitos').it('acha o que é do projeto com a pasta escrita com / ou com \\', async () => {
    const written = at('proj').replaceAll('\\', '/');
    await json(at('user.json'), { projects: { [at('proj')]: { enabledMcpjsonServers: ['docs'] }, [written]: { mcpServers: { serena: { command: 's' } } } } });
    await json(at('user', 'plugins', 'installed_plugins.json'), { plugins: { 'local@m': [{ scope: 'project', projectPath: written, version: '1' }] } });
    const found = await inventory().read({ workspaceDirectory: at('wt'), configDir: at('accounts', 'a') });
    expect(found.plugins.map((plugin) => plugin.id)).toEqual(['local@m']);
    expect(found.mcps.map((mcp) => mcp.name).sort()).toEqual(['docs', 'serena']);
  });

  it('leva para a conta sem mexer no que é dela, e tira o que saiu da origem', async () => {
    const account = at('accounts', 'a');
    const projection = new AccountToolsProjectionAdapter(at('accounts'));
    await json(path.join(account, 'plugins', 'installed_plugins.json'), { plugins: { 'mine@m': [{ scope: 'user' }] } });
    const target = { workspaceDirectory: at('proj'), configDir: account };

    expect(await projection.apply(account, await inventory().read(target))).toEqual([]);
    const registry = await read(path.join(account, 'plugins', 'installed_plugins.json'));
    expect(Object.keys(registry['plugins'] ?? {}).sort()).toEqual(['local@m', 'mine@m', 'super@m']);
    expect((await fs.lstat(path.join(account, 'skills', 'handoff'))).isSymbolicLink()).toBe(true);
    expect(await fs.realpath(path.join(account, 'skills', 'handoff'))).toBe(await fs.realpath(at('user', 'skills', 'handoff')));

    await json(at('user', 'plugins', 'installed_plugins.json'), { plugins: {} });
    await fs.rm(at('user', 'skills', 'handoff'), { recursive: true, maxRetries: 5 });
    await projection.apply(account, await inventory().read(target));
    expect(Object.keys((await read(path.join(account, 'plugins', 'installed_plugins.json')))['plugins'] ?? {})).toEqual(['mine@m']);
    await expect(fs.lstat(path.join(account, 'skills', 'handoff'))).rejects.toThrow();
  });

  it('nunca escreve fora das contas do Bento; registro estragado vira aviso e fica intacto', async () => {
    const projection = new AccountToolsProjectionAdapter(at('accounts'));
    const found = await inventory().read({ workspaceDirectory: at('proj'), configDir: null });
    expect(await projection.apply(at('user'), found)).toEqual(['A pasta da conta não é do Bento: nada foi escrito nela.']);

    const registry = at('accounts', 'a', 'plugins', 'installed_plugins.json');
    await fs.mkdir(path.dirname(registry), { recursive: true });
    await fs.writeFile(registry, '{');
    expect((await projection.apply(at('accounts', 'a'), found))[0]).toContain('Não foi possível ler');
    expect(await fs.readFile(registry, 'utf-8')).toBe('{');
  });
});
