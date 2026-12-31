import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type RelaunchRecipe } from '@bento/core-domain';
import { expectMode } from '@bento/test-support';
import { JsonFileRecipeStore, JsonFileSeenServerStore } from './ServerStores';

let dir = '';
beforeEach(async () => (dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-servers-'))));
afterEach(async () => fs.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const recipe = (id: string, folder: string): RelaunchRecipe => ({ id, tabSession: 'bento_a', name: 'node', folder, argv: ['node', 's.js'], nodeDir: null, port: null, ports: [3333] });

describe('receitas e vistos em disco', () => {
  it('grava 0600, troca pelo mesmo id, some com a pasta e sai pelo remove', async () => {
    const file = path.join(dir, 'nova', 'recipes.json');
    const store = new JsonFileRecipeStore(file);
    await Promise.all([store.save([recipe('a', dir)]), store.save([recipe('b', dir), recipe('c', path.join(dir, 'sumiu'))])]);
    await store.save([{ ...recipe('a', dir), name: 'vite' }]);
    expect((await store.all()).map((item) => `${item.id}:${item.name}`).sort()).toEqual(['a:vite', 'b:node']);
    expectMode(file, 0o600);
    await store.remove('a');
    expect((await new JsonFileRecipeStore(file).all()).map((item) => item.id)).toEqual(['b']);
  });

  it('arquivo ilegível é lista vazia', async () => {
    const file = path.join(dir, 'x.json');
    await fs.writeFile(file, '{"id":');
    expect(await new JsonFileRecipeStore(file).all()).toEqual([]);
    expect((await new JsonFileSeenServerStore(file).seen()).size).toBe(0);
  });

  it('vistos acumulam e só os mais novos ficam', async () => {
    const store = new JsonFileSeenServerStore(path.join(dir, 'seen.json'), 3);
    await store.mark(['1:1', '2:2']);
    await store.mark(['2:2', '3:3', '4:4']);
    expect([...(await store.seen())]).toEqual(['2:2', '3:3', '4:4']);
  });
});
