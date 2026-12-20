import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { resolveNodeRuntime } from '../../../shared/nodeRuntime';

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('Falha ao alocar porta local para o Theia.')));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

function checkServerReady(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve((res.statusCode ?? 500) < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkServerReady(url)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timeout aguardando backend do Eclipse Theia em ${url}.`);
}

/**
 * Em dev o Theia roda de `src-gen` (usa o node_modules do repositório); no executável só existe o
 * `lib/` empacotado pelo `theia build`, que roda sozinho.
 */
export function findBackendEntry(theiaAppDir: string): string {
  const candidates = [
    path.join(theiaAppDir, 'src-gen', 'backend', 'main.js'),
    path.join(theiaAppDir, 'lib', 'backend', 'main.js')
  ];
  const entry = candidates.find((candidate) => fs.existsSync(candidate));
  if (!entry) {
    throw new Error(`Backend do Eclipse Theia não encontrado em "${theiaAppDir}". Execute yarn build:ide.`);
  }
  return entry;
}

/**
 * Argumentos do backend do Theia. As extensões VS Code embutidas (Vue, TypeScript, Prettier,
 * gramáticas) ficam em `<app do Theia>/plugins`, ao lado do `lib/`, em dev e no executável.
 */
export function theiaBackendArgs(backendEntry: string, port: number, theiaAppDir: string): string[] {
  return [
    backendEntry,
    '--hostname=127.0.0.1',
    `--port=${port}`,
    `--plugins=local-dir:${path.join(theiaAppDir, 'plugins')}`
  ];
}

export class TheiaBackendProcessManager {
  private childProcess: ChildProcess | null = null;
  private baseUrl: string | null = null;
  private startupPromise: Promise<string> | null = null;

  public constructor(
    private readonly theiaAppDir: string,
    private readonly tabsFilePath: string,
    private readonly tmuxSocketPath: string,
    private readonly claudeAccountsPath: string
  ) {}

  public async ensureStarted(): Promise<string> {
    const overrideUrl = process.env['BENTO_IDE_URL']?.trim();
    if (overrideUrl && overrideUrl.length > 0) {
      return overrideUrl;
    }

    if (this.baseUrl && this.childProcess && !this.childProcess.killed) {
      return this.baseUrl;
    }

    if (!this.startupPromise) {
      this.startupPromise = this.startInternal().finally(() => {
        this.startupPromise = null;
      });
    }

    return this.startupPromise;
  }

  public buildTabUrl(baseUrl: string, workspaceDirectory: string): string {
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    return `${normalizedBase}/#${encodeURI(workspaceDirectory)}`;
  }

  public stop(): void {
    const pid = this.childProcess?.pid;
    if (pid) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        this.childProcess?.kill('SIGKILL');
      }
    }
    this.childProcess = null;
    this.baseUrl = null;
  }

  private async startInternal(): Promise<string> {
    const backendEntry = findBackendEntry(this.theiaAppDir);
    const port = await findFreePort();
    const url = `http://127.0.0.1:${port}`;
    const node = resolveNodeRuntime();

    this.childProcess = spawn(
      node.command,
      theiaBackendArgs(backendEntry, port, this.theiaAppDir),
      {
        cwd: this.theiaAppDir,
        detached: true,
        env: {
          ...process.env,
          ...node.env,
          BENTO_TABS_PATH: this.tabsFilePath,
          BENTO_TMUX_SOCKET: this.tmuxSocketPath,
          BENTO_CLAUDE_ACCOUNTS_PATH: this.claudeAccountsPath
        },
        stdio: 'ignore'
      }
    );
    this.childProcess.unref();

    await waitForServer(url, 25_000);
    this.baseUrl = url;
    return url;
  }
}
