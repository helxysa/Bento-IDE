import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DockerCliResourcesAdapter } from './DockerCliResourcesAdapter';

const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', timeout: 120_000 }).trim();
const hasDocker = (() => {
  try {
    docker('version', '--format', '{{.Server.Version}}');
    return true;
  } catch {
    return false;
  }
})();

const suffix = `${process.pid}-${Date.now()}`;
const container = `bento-test-db-${suffix}`;
const volume = `bento-test-dados-${suffix}`;

async function stateOf(adapter: DockerCliResourcesAdapter): Promise<string | undefined> {
  const snapshot = await adapter.snapshot();
  return snapshot.available ? snapshot.containers.find((item) => item.name === container)?.state : undefined;
}

/** Docker de verdade, sem janela: desligar e religar o mesmo container mantém o dado do volume. */
describe.skipIf(!hasDocker)('ações do Docker (integração real)', () => {
  const adapter = new DockerCliResourcesAdapter();

  beforeAll(() => {
    docker('volume', 'create', volume);
    docker('run', '-d', '--name', container, '-v', `${volume}:/data`, 'alpine:3', 'sh', '-c', 'echo dado-intacto > /data/x && exec sleep 600');
  }, 180_000);

  afterAll(() => {
    execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
    execFileSync('docker', ['volume', 'rm', '-f', volume], { stdio: 'ignore' });
  }, 60_000);

  it('desliga, religa e o dado no volume continua', async () => {
    expect(await stateOf(adapter)).toBe('running');
    await adapter.stop(container);
    expect(await stateOf(adapter)).toBe('exited');
    await adapter.start(container);
    expect(await stateOf(adapter)).toBe('running');
    expect(docker('exec', container, 'cat', '/data/x')).toBe('dado-intacto');
  }, 90_000);

  it('volume montado não sai; com o container removido, sai', async () => {
    await expect(adapter.removeVolume(volume)).rejects.toThrow(/Docker|preso/);
    docker('rm', '-f', container);
    await adapter.removeVolume(volume);
    expect(docker('volume', 'ls', '-q', '--filter', `name=${volume}`)).toBe('');
  }, 60_000);
});
