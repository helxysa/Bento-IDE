import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type RelaunchRecipe } from '@bento/core-domain';
import { TmuxCliSessionAdapter } from '../../task-tabs';
import { TmuxServerLauncher } from './TmuxServerLauncher';
import { ProcTabProcessScanner } from './ProcTabProcessScanner';

const TMUX = '/usr/bin/tmux';
const PORT = 47_311;

describe.skipIf(!fs.existsSync(TMUX))('TmuxServerLauncher com tmux real', () => {
  let dir = '';
  let socket = '';
  let launcher: TmuxServerLauncher;
  let recipe: RelaunchRecipe;

  beforeAll(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bento-relaunch-')));
    socket = path.join(dir, 'tmux.sock');
    fs.writeFileSync(path.join(dir, 'o servidor.js'), "require('node:http').createServer((q, r) => r.end()).listen(Number(process.env.PORT), '127.0.0.1');\n");
    recipe = { id: 'abc12345', tabSession: 'bento_dona', name: 'node', folder: dir, argv: ['node', 'o servidor.js'], nodeDir: path.dirname(process.execPath), port: PORT, ports: [PORT] };
    launcher = new TmuxServerLauncher({
      terminal: new TmuxCliSessionAdapter(socket, TMUX, async () => ({})),
      socketPath: socket,
      tmuxBinary: TMUX,
      ownerOf: async () => ({ tabIndex: 1, portOffset: 100 })
    });
  });

  afterAll(async () => {
    await launcher.kill(recipe.id).catch(() => undefined);
    try {
      execFileSync(TMUX, ['-S', socket, 'kill-server'], { stdio: 'ignore' });
    } catch {
      // Sem sessão, o servidor já saiu.
    }
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  const status = () => launcher.status(recipe.id);

  it('sobe com a marca da aba dona, escuta, ocupa a porta e sai no kill; religar de novo funciona', async () => {
    for (let round = 0; round < 2; round += 1) {
      await launcher.launch(recipe);
      await expect.poll(async () => (await status()).ports, { timeout: 10_000 }).toEqual([PORT]);
      expect(await launcher.busyPort([PORT])).toBe('node');
      const found = await new ProcTabProcessScanner(socket, path.join(dir, 'browser'), TMUX, -1).scan(['bento_dona']);
      expect(found.byTab.get('bento_dona')?.[0]).toMatchObject({ detached: true, ports: [PORT], launch: { argv: ['node', 'o servidor.js'] } });
    }
    await launcher.kill(recipe.id);
    await expect.poll(async () => await launcher.busyPort([PORT]), { timeout: 5_000 }).toBeNull();
    expect(await status()).toEqual({ alive: false, exitCode: null, ports: [] });
  }, 40_000);

  it('comando que sai diz o código e não deixa processo', async () => {
    await launcher.launch({ ...recipe, argv: ['sh', '-c', 'exit 7'] });
    await expect.poll(async () => await status(), { timeout: 10_000 }).toEqual({ alive: false, exitCode: 7, ports: [] });
  }, 20_000);
});
