import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DockerCliResourcesAdapter, isReadOnlyDockerCommand } from './DockerCliResourcesAdapter';
import { normalizeImageReference, parseDockerSize, parseImages, parseInspect, parseStats, parseSystemDfVolumes } from './dockerParsers';

// Amostras reais (Docker 29), com caminhos trocados por genéricos.
const INSPECT = JSON.stringify([
  {
    Id: 'f21923c93deab9c7cb4ff11f104ed6746ed2b8424be0a95ea67990da59394cad',
    Name: '/tech-labs-devtools-saml-idp-1',
    RestartCount: 2,
    Config: {
      Image: 'kristophjunge/test-saml-idp:1.15',
      Labels: {
        'com.docker.compose.project': 'tech-labs-devtools',
        'com.docker.compose.service': 'saml-idp',
        'com.docker.compose.project.working_dir': '/home/dev/techlabs/backend',
        'com.docker.compose.project.config_files': '/home/dev/techlabs/backend/a.yml,/tmp/b.yml'
      }
    },
    State: { Status: 'running', StartedAt: '2026-12-14T18:37:00.898223982Z', Health: { Status: 'healthy' } },
    NetworkSettings: {
      Ports: { '80/tcp': null, '8080/tcp': [{ HostIp: '0.0.0.0', HostPort: '8080' }, { HostIp: '::', HostPort: '8080' }] }
    },
    Mounts: [{ Type: 'bind' }, { Type: 'volume', Name: 'tech-labs_beat' }]
  },
  {
    Id: '6ff5f0c90124aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    Name: '/solto',
    Config: { Image: 'alpine', Labels: null },
    State: { Status: 'exited', StartedAt: '2026-12-14T18:35:52Z' },
    NetworkSettings: { Ports: {} },
    Mounts: []
  }
]);
const STATS =
  '{"BlockIO":"8.5MB / 18.2MB","CPUPerc":"0.15%","Container":"f21923c93dea","ID":"f21923c93dea","MemPerc":"0.02%","MemUsage":"3.863MiB / 15.34GiB","Name":"tech-labs-devtools-saml-idp-1","NetIO":"37.9kB / 18.8kB","PIDs":"7"}\n';
const SYSTEM_DF = JSON.stringify({
  Images: [],
  Containers: [],
  Volumes: [
    {
      Driver: 'local',
      Labels: 'com.docker.compose.config-hash=a6ff,com.docker.compose.project=flake-ia-infra,com.docker.compose.version=5.7.0,com.docker.compose.volume=postgres_data',
      Links: '1',
      Name: 'flake-ia-infra_postgres_data',
      Size: '135.3MB'
    },
    { Driver: 'local', Labels: 'com.docker.volume.anonymous=', Links: '0', Name: '00c7b786', Size: '0B' }
  ],
  BuildCache: []
});
const IMAGES =
  '{"Containers":"3","ID":"3c08978fbf05","Repository":"tech-labs-backend","Size":"285MB","Tag":"dev"}\n' +
  '{"Containers":"0","ID":"593f28b01623","Repository":"alpine","Size":"9.74MB","Tag":"latest"}\n';

describe('parsers do Docker', () => {
  it('lê tamanhos em SI e binário', () => {
    expect(parseDockerSize('135.3MB')).toBe(135_300_000);
    expect(parseDockerSize('3.863MiB')).toBe(Math.round(3.863 * 1024 ** 2));
    expect(parseDockerSize('0B')).toBe(0);
    expect(parseDockerSize('N/A')).toBeNull();
  });

  it('inspect + stats: compose, portas publicadas sem repetir IPv4/IPv6, volumes, saúde e uso', () => {
    const [idp, solto] = parseInspect(INSPECT, parseStats(STATS));
    expect(idp).toEqual({
      name: 'tech-labs-devtools-saml-idp-1',
      image: 'kristophjunge/test-saml-idp:1.15',
      state: 'running',
      health: 'healthy',
      startedAt: '2026-12-14T18:37:00.898223982Z',
      restartCount: 2,
      ports: ['80/tcp', '8080→8080/tcp'],
      composeProject: 'tech-labs-devtools',
      service: 'saml-idp',
      workingDir: '/home/dev/techlabs/backend',
      volumes: ['tech-labs_beat'],
      cpuPercent: 0.15,
      memoryBytes: Math.round(3.863 * 1024 ** 2)
    });
    expect(solto).toMatchObject({ image: 'alpine:latest', state: 'exited', startedAt: null, workingDir: null, cpuPercent: null });
  });

  it('volumes do system df (projeto, tamanho, em uso) e imagens', () => {
    expect(parseSystemDfVolumes(SYSTEM_DF)).toEqual([
      { name: 'flake-ia-infra_postgres_data', composeProject: 'flake-ia-infra', sizeBytes: 135_300_000, inUse: true },
      { name: '00c7b786', composeProject: null, sizeBytes: 0, inUse: false }
    ]);
    expect(parseImages(IMAGES)).toEqual([
      { reference: 'tech-labs-backend:dev', sizeBytes: 285_000_000 },
      { reference: 'alpine:latest', sizeBytes: 9_740_000 }
    ]);
    expect(normalizeImageReference('ghcr.io/org/app')).toBe('ghcr.io/org/app:latest');
    expect(normalizeImageReference('localhost:5000/app:1')).toBe('localhost:5000/app:1');
  });
});

describe('DockerCliResourcesAdapter', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bento-docker-'));
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('só aceita os subcomandos de leitura', () => {
    expect(isReadOnlyDockerCommand(['stats', '--no-stream', '--format', 'x'])).toBe(true);
    expect(isReadOnlyDockerCommand(['volume', 'ls'])).toBe(true);
    for (const args of [['stats'], ['rm', 'x'], ['stop', 'x'], ['volume', 'rm', 'x'], ['system', 'prune'], ['compose', 'down']]) {
      expect(isReadOnlyDockerCommand(args)).toBe(false);
    }
  });

  it('sem Docker (binário inexistente) fica indisponível', async () => {
    expect(await new DockerCliResourcesAdapter(path.join(dir, 'nao-existe')).snapshot()).toEqual({ available: false });
  });

  it('lê com um docker falso e só chama subcomandos de leitura', async () => {
    const log = path.join(dir, 'calls.log');
    const fake = path.join(dir, 'docker');
    fs.writeFileSync(path.join(dir, 'inspect.json'), INSPECT);
    fs.writeFileSync(path.join(dir, 'stats.txt'), STATS);
    fs.writeFileSync(path.join(dir, 'df.json'), SYSTEM_DF);
    fs.writeFileSync(path.join(dir, 'images.txt'), IMAGES);
    fs.writeFileSync(
      fake,
      `#!/bin/sh\necho "$*" >> "${log}"\ncase "$1" in\n` +
        `ps) echo f21923c93deab9c7cb4ff11f104ed6746ed2b8424be0a95ea67990da59394cad ;;\n` +
        `inspect) cat "${dir}/inspect.json" ;;\nstats) cat "${dir}/stats.txt" ;;\n` +
        `system) cat "${dir}/df.json" ;;\nimage) cat "${dir}/images.txt" ;;\nesac\n`,
      { mode: 0o755 }
    );
    const snapshot = await new DockerCliResourcesAdapter(fake).snapshot();
    expect(snapshot.available && snapshot.containers.map((item) => item.name)).toEqual(['tech-labs-devtools-saml-idp-1', 'solto']);
    const calls = fs.readFileSync(log, 'utf8').trim().split('\n');
    expect(calls.every((line) => isReadOnlyDockerCommand(line.split(' ')))).toBe(true);
  });

  const hasDocker = (() => {
    try {
      execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'ignore', timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  })();

  it.skipIf(!hasDocker)('Docker de verdade: lê sem erro', async () => {
    const snapshot = await new DockerCliResourcesAdapter().snapshot();
    expect(snapshot.available).toBe(true);
  }, 30_000);
});
