import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { type ClaudeLoginGateway, type ClaudeLoginResult } from '@bento/core-domain';
import { ClaudeBinaryResolver } from './ClaudeBinaryResolver';

interface TerminalCandidate {
  readonly command: string;
  readonly execFlag: string;
}

const TERMINAL_CANDIDATES: ReadonlyArray<TerminalCandidate> = [
  { command: 'x-terminal-emulator', execFlag: '-e' },
  { command: 'ghostty', execFlag: '-e' },
  { command: 'cosmic-term', execFlag: '-e' },
  { command: 'gnome-terminal', execFlag: '--' },
  { command: 'kitty', execFlag: '-e' },
  { command: 'alacritty', execFlag: '-e' }
];

const LOGIN_SHELL_SCRIPT = [
  'unset ANTHROPIC_API_KEY',
  'export CLAUDE_CONFIG_DIR="$1"',
  'echo "=== Bento IDE: Login OAuth Claude Code ==="',
  'echo "Perfil isolado: $CLAUDE_CONFIG_DIR"',
  'echo ""',
  '"$2" auth login || "$2"',
  'echo ""',
  'read -rp "Pressione Enter para fechar esta janela..."'
].join('\n');

export type BinaryLookupFn = (binaryName: string) => Promise<string | null>;
export type SpawnDetachedFn = (
  command: string,
  args: ReadonlyArray<string>,
  env: Record<string, string>
) => void;

const defaultBinaryResolver = new ClaudeBinaryResolver();

async function defaultBinaryLookup(binaryName: string): Promise<string | null> {
  return defaultBinaryResolver.findBinary(binaryName);
}

function defaultSpawnDetached(
  command: string,
  args: ReadonlyArray<string>,
  env: Record<string, string>
): void {
  const child = spawn(command, [...args], {
    env,
    detached: true,
    stdio: 'ignore'
  });
  child.unref();
}

function buildIsolatedEnv(configDir: string): Record<string, string> {
  const cleanEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key !== 'ANTHROPIC_API_KEY' && value !== undefined) {
      cleanEnv[key] = value;
    }
  }
  cleanEnv['CLAUDE_CONFIG_DIR'] = configDir;
  return cleanEnv;
}

export class ClaudeAccountLoginRunner implements ClaudeLoginGateway {
  public constructor(
    private readonly accountsRootDir: string,
    private readonly findBinary: BinaryLookupFn = defaultBinaryLookup,
    private readonly spawnDetached: SpawnDetachedFn = defaultSpawnDetached
  ) {}

  public resolveAccountConfigDir(accountId: string): string {
    return path.join(this.accountsRootDir, accountId);
  }

  public async isAccountAuthenticated(configDir: string): Promise<boolean> {
    try {
      const entries = await fs.readdir(configDir);
      const jsonCandidates = entries.filter((name) => name.endsWith('.json'));
      for (const fileName of jsonCandidates) {
        const stats = await fs.stat(path.join(configDir, fileName));
        if (stats.isFile() && stats.size > 2) {
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  }

  public async launchInteractiveLogin(configDir: string): Promise<ClaudeLoginResult> {
    await fs.mkdir(configDir, { recursive: true, mode: 0o700 });

    const claudeBin = await this.findBinary('claude');
    if (!claudeBin) {
      return {
        launched: false,
        message: `Diretório isolado criado em "${configDir}". Instale o Claude Code CLI (@anthropic-ai/claude-code) e execute: CLAUDE_CONFIG_DIR="${configDir}" claude auth login`
      };
    }

    const terminal = await this.findAvailableTerminal();
    if (!terminal) {
      return {
        launched: false,
        message: `Nenhum terminal gráfico encontrado. Execute manualmente no seu terminal: env -u ANTHROPIC_API_KEY CLAUDE_CONFIG_DIR="${configDir}" "${claudeBin}" auth login`
      };
    }

    const isolatedEnv = buildIsolatedEnv(configDir);
    const args = [
      terminal.execFlag,
      'bash',
      '-lc',
      LOGIN_SHELL_SCRIPT,
      '_',
      configDir,
      claudeBin
    ];

    this.spawnDetached(terminal.binaryPath, args, isolatedEnv);

    return {
      launched: true,
      message: `Terminal interativo aberto (${path.basename(terminal.binaryPath)}) para login OAuth em "${configDir}" (ANTHROPIC_API_KEY removida).`
    };
  }

  private async findAvailableTerminal(): Promise<{
    readonly binaryPath: string;
    readonly execFlag: string;
  } | null> {
    for (const candidate of TERMINAL_CANDIDATES) {
      const resolved = await this.findBinary(candidate.command);
      if (resolved) {
        return { binaryPath: resolved, execFlag: candidate.execFlag };
      }
    }
    return null;
  }
}
