import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findChromiumBinary, sortBuilds } from './ChromiumLocator';

describe('ChromiumLocator', () => {
  it('ordena builds do mais novo para o mais antigo e ignora outros nomes', () => {
    expect(sortBuilds(['chromium-1217', 'ffmpeg-1011', 'chromium-1255', 'chromium_headless_shell-1255'])).toEqual([
      'chromium-1255',
      'chromium-1217'
    ]);
  });

  it('acha o executável no cache e cai fora sem cache', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-pw-'));
    const dir = path.join(root, 'chromium-1300', 'chrome-linux64');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'chrome'), '#!/bin/sh\n', { mode: 0o755 });
    expect(await findChromiumBinary({ PLAYWRIGHT_BROWSERS_PATH: root })).toBe(path.join(dir, 'chrome'));
    expect(await findChromiumBinary({ PLAYWRIGHT_BROWSERS_PATH: path.join(root, 'nada') })).toBeNull();
    await fs.promises.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
});
