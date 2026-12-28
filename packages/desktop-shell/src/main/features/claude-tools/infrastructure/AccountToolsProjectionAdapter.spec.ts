import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AccountToolsProjectionAdapter } from './AccountToolsProjectionAdapter';

describe('skill que já é da conta', () => {
  it('fica como está e não entra no que o Bento pode apagar', async () => {
    const base = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-proj-'));
    const account = path.join(base, 'a');
    await fs.mkdir(path.join(account, 'skills', 'handoff'), { recursive: true });
    const projection = new AccountToolsProjectionAdapter(base);
    await projection.apply(account, { plugins: [], mcps: [], warnings: [], marketplaces: { m: {} }, skills: [{ name: 'handoff', directory: '/x' }] });
    expect((await fs.lstat(path.join(account, 'skills', 'handoff'))).isDirectory()).toBe(true);
    expect(JSON.parse(await fs.readFile(path.join(account, '.bento-tools.json'), 'utf-8'))).toEqual({ plugins: [], skills: [] });
    await fs.rm(base, { recursive: true, force: true, maxRetries: 5 });
  });
});
