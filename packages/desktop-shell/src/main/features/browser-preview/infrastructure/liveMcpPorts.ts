import { promises as fs } from 'node:fs';
import path from 'node:path';
import { BROWSER_MCP_LAUNCHER_FILE } from '../../../shared/browserMcpLauncher';

const PROC = '/proc';

async function readArgs(pid: string): Promise<string[]> {
  const raw = await fs.readFile(path.join(PROC, pid, 'cmdline'), 'utf8').catch(() => '');
  return raw.split('\0').filter((arg) => arg.length > 0);
}

async function parentOf(pid: string): Promise<string | null> {
  const status = await fs.readFile(path.join(PROC, pid, 'status'), 'utf8').catch(() => '');
  return /^PPid:\s+(\d+)$/m.exec(status)?.[1] ?? null;
}

/**
 * Porta do `--cdp-endpoint` de um processo do MCP do Playwright (`bento-browser`); null se não é um.
 * No executável o processo aparece como o lançador estável, não como o `cli.js`.
 */
export function cdpPortOfMcpArgs(args: ReadonlyArray<string>): number | null {
  if (!args.some((arg) => arg.includes('@playwright/mcp') || path.basename(arg) === BROWSER_MCP_LAUNCHER_FILE)) {
    return null;
  }
  const endpoint = args[args.indexOf('--cdp-endpoint') + 1] ?? '';
  const port = Number(/^http:\/\/127\.0\.0\.1:(\d+)$/.exec(endpoint)?.[1] ?? NaN);
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : null;
}

/** Nome do arquivo `--mcp-config` (sem `.json`) com que o Claude foi aberto: é o id da aba. */
export function mcpConfigNameOfArgs(args: ReadonlyArray<string>): string | null {
  const index = args.indexOf('--mcp-config');
  const file = index >= 0 ? args[index + 1] : undefined;
  return file?.endsWith('.json') ? path.basename(file, '.json') : null;
}

interface McpProcess {
  readonly pid: string;
  readonly args: ReadonlyArray<string>;
  readonly port: number;
  /** Aba (nome do `--mcp-config` do Claude pai). */
  readonly tab: string;
}

/** Processo do daemon de sessões em segundo plano do Claude (`claude bg-spare`, `bg-pty-host`, `daemon`). */
export function isBackgroundClaudeArgs(args: ReadonlyArray<string>): boolean {
  return /^(bg-[a-z-]+|daemon)$/.test(args[1] ?? '');
}

interface ScannedMcp {
  readonly pid: string;
  readonly args: ReadonlyArray<string>;
  readonly port: number;
  readonly parentArgs: ReadonlyArray<string>;
}

async function scanAllMcps(): Promise<ScannedMcp[]> {
  const pids = (await fs.readdir(PROC).catch(() => [])).filter((name) => /^\d+$/.test(name));
  const found = await Promise.all(
    pids.map(async (pid): Promise<ScannedMcp | null> => {
      const args = await readArgs(pid);
      const port = cdpPortOfMcpArgs(args);
      const parent = port === null ? null : await parentOf(pid);
      return port !== null && parent ? { pid, args, port, parentArgs: await readArgs(parent) } : null;
    })
  );
  return found.filter((item): item is ScannedMcp => item !== null);
}

async function scanMcpProcesses(): Promise<McpProcess[]> {
  return (await scanAllMcps()).flatMap(({ pid, args, port, parentArgs }) => {
    const tab = mcpConfigNameOfArgs(parentArgs);
    return tab ? [{ pid, args, port, tab }] : [];
  });
}

/**
 * Portas de MCPs `bento-browser` presos a sessões em segundo plano do Claude: não dá para saber de
 * qual aba são, e podem estar mexendo no navegador de qualquer uma.
 */
export async function findBackgroundBrowserMcpPorts(): Promise<number[]> {
  const ports = (await scanAllMcps()).filter((item) => isBackgroundClaudeArgs(item.parentArgs)).map((item) => item.port);
  return [...new Set(ports)];
}

/**
 * Portas que os MCPs `bento-browser` vivos usam, por aba (nome do `--mcp-config` do Claude pai).
 * O Claude guarda o endpoint com que abriu enquanto vive, inclusive depois de o Bento reiniciar:
 * esta é a porta que ele vai chamar, mesmo que o arquivo da aba já diga outra.
 */
export async function findLiveMcpPorts(): Promise<Map<string, number[]>> {
  const found = new Map<string, number[]>();
  for (const { tab, port } of await scanMcpProcesses()) {
    found.set(tab, [...new Set([...(found.get(tab) ?? []), port])]);
  }
  return found;
}

async function missing(file: string | null | undefined): Promise<boolean> {
  if (!file || !path.isAbsolute(file)) {
    return false;
  }
  return file.endsWith(' (deleted)') || !(await fs.stat(file).then(() => true, () => false));
}

/** Executável ou script do processo sumiu do disco (ex.: montagem do AppImage antigo desfeita). */
export async function runsFromMissingFiles(pid: string, args: ReadonlyArray<string>): Promise<boolean> {
  const exe = await fs.readlink(path.join(PROC, pid, 'exe')).catch(() => null);
  return (await missing(exe)) || (await missing(args[1]));
}

/**
 * Abas cujo Claude ainda usa um MCP `bento-browser` de uma versão do Bento que já saiu do disco.
 * Esse MCP cai na primeira chamada e o Claude não consegue religá-lo (a config que ele leu ao
 * abrir aponta para a montagem antiga). Só reabrir o Claude resolve.
 */
export async function findTabsWithStaleBrowserMcp(): Promise<Set<string>> {
  const processes = await scanMcpProcesses();
  const stale = await Promise.all(processes.map(async (item) => ((await runsFromMissingFiles(item.pid, item.args)) ? item.tab : null)));
  return new Set(stale.filter((tab): tab is string => tab !== null));
}
