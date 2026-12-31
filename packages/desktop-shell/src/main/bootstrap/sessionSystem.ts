import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type AgentSessionProbe, type ClaudeSessionReader, type ProcessStopGateway, type TabProcessScanGateway, type TabSessionStateGateway } from '@bento/core-domain';
import { TmuxAgentProbe, TmuxTabSessionStateAdapter } from '../features/agents';
import { TmuxClaudeSessionReader } from '../features/claude-tools';
import { powerShellHistoryPaths, shellHistoryPaths, type ShellHistoryPaths } from '../features/command-mirror';
import { createWindowsSessionLaunch, ServiceAgentProbe, ServiceClaudeSessionReader, ServiceSessionAdapter, ServiceSessionScreens, ServiceTabProcessScanner, ServiceTabSessionStates, sessionAddressOf, SessionServiceClient } from '../features/session-service';
import { ProcEnviron, ProcProcessStopAdapter, ProcTabProcessScanner, readTmuxPanePids, resolveSocketPath } from '../features/resources';
import { resolveDefaultTmuxSocketPath, resolvePythonTerminalEnv, type SessionScreens, type SessionTerminals, TmuxCliSessionAdapter, TmuxSessionScreens } from '../features/task-tabs';
import { dataDirectoriesFor } from '../platform/dataDirectories';
import { createProgramLookup } from '../platform/programLookup';
import { createRunningProcesses, forScreens } from '../platform/runningProcesses';
import { createWindowsOpenPrograms } from '../platform/windowsOpenPrograms';
import { findWindowsShells } from '../platform/windowsShells';
import { launchInPlace, type OutlivingLaunch, resolveNodeRuntime, toUnpackedPath } from '../shared/nodeRuntime';

type Env = Readonly<Record<string, string | undefined>>;

/** Tudo o que o Bento pergunta ou pede às sessões de terminal, no jeito deste sistema. */
export interface SessionSystem {
  /** Endereço das sessões; a pasta dele guarda o que só vale enquanto elas vivem (espelhos, fila de comandos). */
  readonly socketPath: string;
  /** Quem guarda as sessões existe nesta máquina (o serviço do Windows vem com o Bento). */
  readonly isInstalled: () => Promise<boolean>;
  readonly terminals: SessionTerminals;
  readonly agentProbe: AgentSessionProbe;
  /** O mesmo, para a lateral e a Central, que perguntam sem parar. Nunca para decidir encerrar algo. */
  readonly screenProbe: AgentSessionProbe;
  /** Situação do Claude aberto em cada aba, para reabrir o parado com as extensões novas (R81). */
  readonly claudeSessions: ClaudeSessionReader;
  readonly tabStates: TabSessionStateGateway;
  readonly screens: SessionScreens;
  /** Processo de cada sessão viva: dali saem todos os que ela abriu. */
  readonly processIds: () => Promise<ReadonlyMap<string, ReadonlyArray<number>>>;
  /** O que cada aba deixou rodando (R90); a pasta dos perfis separa o navegador do Bento. */
  readonly tabProcesses: (browserProfileRoot: string) => TabProcessScanGateway;
  /** Encerra o que foi mostrado à pessoa: só o `buildRunningLeftovers.ts` usa (FF-86). */
  readonly processStop: ProcessStopGateway;
  /** Aba de cada processo que se soltou do terminal dela; no Windows não há como saber, e vem vazio. */
  readonly tabMarks: (pids: ReadonlyArray<number>) => Promise<ReadonlyMap<number, string>>;
  /** Variáveis com que o Theia acha as sessões (e o shell de quem abre um terminal fora delas). */
  readonly viewerEnvironment: () => Promise<Readonly<Record<string, string>>>;
  /** Hook e fila dos comandos digitados no terminal comum de cada aba (R71). */
  readonly shellHistory: ShellHistoryPaths;
}

export interface SessionSystemOptions {
  readonly env: Env;
  /** Outro endereço, longe das sessões do Bento aberto (testes). */
  readonly socketPath?: string;
  /** Arquivo do serviço de sessões (Windows). */
  readonly serviceEntry: string;
  /** Como abrir o serviço para ele não fechar com o Bento; sem isso, de onde está. */
  readonly outlive?: OutlivingLaunch;
}

/** O que o serviço precisa do Windows; o ambiente do Bento, que pode ter segredo, não vai junto. */
const SERVICE_ENVIRONMENT = new Set(['APPDATA', 'COMSPEC', 'HOMEDRIVE', 'HOMEPATH', 'LOCALAPPDATA', 'PATH', 'PATHEXT', 'PROGRAMDATA', 'SYSTEMDRIVE', 'SYSTEMROOT', 'TEMP', 'TMP', 'USERPROFILE', 'WINDIR']);

function linuxSessions(socketPath: string): SessionSystem {
  const shellHistory = shellHistoryPaths(path.dirname(socketPath));
  const agentProbe = new TmuxAgentProbe(socketPath);
  const environ = new ProcEnviron();
  return {
    socketPath,
    shellHistory,
    viewerEnvironment: async () => ({ BENTO_TMUX_SOCKET: socketPath }),
    isInstalled: () => fs.access('/usr/bin/tmux', fs.constants.X_OK).then(() => true, () => false),
    terminals: new TmuxCliSessionAdapter(socketPath, undefined, undefined, shellHistory),
    agentProbe,
    screenProbe: agentProbe,
    claudeSessions: new TmuxClaudeSessionReader(socketPath),
    tabStates: new TmuxTabSessionStateAdapter(socketPath),
    screens: new TmuxSessionScreens(socketPath),
    processIds: () => readTmuxPanePids(socketPath),
    tabProcesses: (browserProfileRoot) => new ProcTabProcessScanner(socketPath, browserProfileRoot),
    processStop: new ProcProcessStopAdapter(),
    tabMarks: async (pids) => environ.tabSessionsOf(pids, await resolveSocketPath(socketPath))
  };
}

function windowsSessions(socketPath: string, { env, serviceEntry, outlive = launchInPlace() }: SessionSystemOptions): SessionSystem {
  const runtime = resolveNodeRuntime();
  const kept = Object.entries(env).filter(([key]) => SERVICE_ENVIRONMENT.has(key.toUpperCase()));
  const environment = Object.fromEntries(kept);
  const address = sessionAddressOf(socketPath);
  const client = new SessionServiceClient({
    address,
    startService: async () => {
      const { command, env: extra, file } = await outlive(serviceEntry);
      const service = spawn(command, [file, socketPath], { env: { ...environment, ...extra }, windowsHide: true, cwd: path.dirname(socketPath), detached: true, stdio: 'ignore' });
      // Não abriu: quem pediu a sessão recebe o erro ao desistir de esperar.
      service.on('error', () => undefined);
      service.unref();
    }
  });
  const processes = createRunningProcesses('win32', env);
  const shownProcesses = forScreens(processes);
  const openPrograms = createWindowsOpenPrograms(env);
  const programs = createProgramLookup('win32', env, env['USERPROFILE'] ?? os.homedir());
  const shells = () => findWindowsShells(env, programs);
  const shellHistory = powerShellHistoryPaths(path.dirname(socketPath));
  const launchOf = createWindowsSessionLaunch({
    shells,
    locate: (name) => programs.find(name),
    history: shellHistory
  });
  return {
    socketPath,
    shellHistory,
    viewerEnvironment: async () => ({ BENTO_SESSION_PIPE: address.pipe, BENTO_SESSION_TOKEN_FILE: address.tokenFile, THEIA_SHELL: (await shells()).interactive }),
    isInstalled: async () => true,
    terminals: new ServiceSessionAdapter({ client, launchOf, baseEnvironment: env, projectEnvironment: resolvePythonTerminalEnv }),
    agentProbe: new ServiceAgentProbe(client, processes),
    screenProbe: new ServiceAgentProbe(client, shownProcesses),
    claudeSessions: new ServiceClaudeSessionReader(client, processes, shownProcesses),
    tabStates: new ServiceTabSessionStates(client, processes),
    processIds: async () => new Map((await client.list().catch(() => [])).map(({ name, pid }) => [name, pid === null ? [] : [pid]])),
    tabProcesses: () => new ServiceTabProcessScanner(client, openPrograms),
    processStop: openPrograms,
    tabMarks: async () => new Map(),
    screens: new ServiceSessionScreens(client, (request) => {
      const { status, stdout } = spawnSync(runtime.command, [toUnpackedPath(serviceEntry), socketPath, 'ask'], { env: { ...environment, ...runtime.env }, windowsHide: true, input: JSON.stringify(request), encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 * 1024 });
      if (status !== 0) {
        throw new Error('O serviço de sessões não respondeu.');
      }
      return JSON.parse(stdout);
    })
  };
}

export function createSessionSystem(platform: NodeJS.Platform, options: SessionSystemOptions): SessionSystem {
  if (platform !== 'win32') {
    return linuxSessions(options.socketPath ?? resolveDefaultTmuxSocketPath());
  }
  const folder = path.join(dataDirectoriesFor(platform, options.env, os.homedir()).profiles, 'sessions');
  return windowsSessions(options.socketPath ?? options.env['BENTO_TMUX_SOCKET']?.trim() ?? path.join(folder, 'bento.sock'), options);
}
