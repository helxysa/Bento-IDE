import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TmuxCliSessionAdapter } from './TmuxCliSessionAdapter';

const cleanupItems: Array<{ adapter: TmuxCliSessionAdapter; sessionName: string; dir: string }> =
  [];

afterEach(async () => {
  for (const item of cleanupItems.splice(0)) {
    await item.adapter.killSession(item.sessionName);
    await fs.rm(item.dir, { recursive: true, force: true });
  }
});

describe('TmuxCliSessionAdapter (Integração Real tmux)', () => {
  it('cria sessão detached idempotente em socket isolado e encerra de forma limpa', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-tmux-test-'));
    const socketPath = path.join(dir, 'bento.sock');
    const adapter = new TmuxCliSessionAdapter(socketPath);
    const sessionName = `bento_test_${crypto.randomUUID().slice(0, 8)}`;
    cleanupItems.push({ adapter, sessionName, dir });

    expect(await adapter.hasSession(sessionName)).toBe(false);

    await adapter.ensureSession({
      sessionName,
      workingDirectory: os.tmpdir(),
      tabIndex: 2,
      portOffset: 20
    });
    expect(await adapter.hasSession(sessionName)).toBe(true);

    // Chamada repetida deve ser idempotente
    await adapter.ensureSession({
      sessionName,
      workingDirectory: os.tmpdir(),
      tabIndex: 2,
      portOffset: 20
    });
    expect(await adapter.hasSession(sessionName)).toBe(true);

    await adapter.killSession(sessionName);
    expect(await adapter.hasSession(sessionName)).toBe(false);
  });

  it('fechar a sessão mata a árvore inteira, inclusive processo que ignora SIGHUP', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bento-tmux-test-'));
    const adapter = new TmuxCliSessionAdapter(path.join(dir, 'bento.sock'));
    const sessionName = `bento_test_${crypto.randomUUID().slice(0, 8)}`;
    cleanupItems.push({ adapter, sessionName, dir });
    await adapter.ensureSession({
      sessionName,
      workingDirectory: os.tmpdir(),
      tabIndex: 3,
      portOffset: 30,
      command: 'nohup sleep 6061 >/dev/null 2>&1 & sleep 6061'
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await adapter.listSessions()).toEqual([sessionName]);
    const sleeps = sleepPids();
    expect(sleeps).toHaveLength(2);

    await adapter.killSession(sessionName);
    expect(await adapter.listSessions()).toEqual([]);
    expect(sleepPids()).toEqual([]);
  });
});

/** Pids dos `sleep 6061` deste teste. */
function sleepPids(): number[] {
  const out = execFileSync('/bin/ps', ['-eo', 'pid=,args='], { encoding: 'utf-8' });
  return out.split('\n').filter((line) => /^\s*\d+ sleep 6061$/.test(line)).map((line) => Number(line.trim().split(/\s+/)[0]));
}
