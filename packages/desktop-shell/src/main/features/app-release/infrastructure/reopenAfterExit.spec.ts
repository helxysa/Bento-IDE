import { spawn, type StdioOptions } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { linuxOnly } from '@bento/test-support';
import { REOPEN_SHELL, reopenAfterExit, reopenCommand } from './reopenAfterExit';

/** Integração real e sem janela: `/bin/sh` de verdade no lugar do AppImage. */
linuxOnly('reabertura do AppImage').describe('reopenAfterExit', () => {
  let dir: string;
  let target: string;
  let report: string;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento reopen '));
    target = path.join(dir, 'Bento IDE.AppImage');
    report = path.join(dir, 'report');
    const script = `#!/bin/sh\n{ ls -l /proc/$$/fd | grep -q keepalive && echo herdou || echo limpo; printf '%s\\n' "$@"; } > "${report}.tmp"\nmv "${report}.tmp" "${report}"\n`;
    await fs.writeFile(target, script, { mode: 0o755 });
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5 });
  });

  const reported = (): Promise<string[]> =>
    vi.waitFor(async () => (await fs.readFile(report, 'utf-8')).trimEnd().split('\n'), { timeout: 5000 });

  it('só abre depois que o Bento sai, com os argumentos intactos', async () => {
    const parent = spawn('sleep', ['30'], { stdio: 'ignore' });
    try {
      reopenAfterExit(target, ['--no-sandbox', 'a b', '$HOME;x'], parent.pid ?? 0);
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(fsSync.existsSync(report)).toBe(false);
      parent.kill();
      expect(await reported()).toEqual(['limpo', '--no-sandbox', 'a b', '$HOME;x']);
    } finally {
      parent.kill();
    }
  });

  it('não herda nenhum descritor, nem acima do 9: o fd 3 seguraria a montagem antiga', async () => {
    const held = fsSync.openSync(path.join(dir, 'keepalive'), 'w');
    try {
      // Do fd 3 ao 40, como os que o Electron deixa abertos. PID 2^22+1 não existe no Linux.
      const stdio: StdioOptions = ['ignore', 'ignore', 'ignore', ...Array<number>(38).fill(held)];
      spawn(REOPEN_SHELL, reopenCommand(target, [], 4194305), { stdio });
      expect((await reported())[0]).toBe('limpo');
    } finally {
      fsSync.closeSync(held);
    }
  });
});
