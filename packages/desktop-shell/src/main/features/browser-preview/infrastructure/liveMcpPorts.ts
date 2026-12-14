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

/**
 * Portas que os MCPs `bento-browser` vivos usam, por aba (nome do `--mcp-config` do Claude pai).
 * O Claude guarda o endpoint com que abriu enquanto vive, inclusive depois de o Bento reiniciar:
 * esta é a porta que ele vai chamar, mesmo que o arquivo da aba já diga outra.
 */
export async function findLiveMcpPorts(): Promise<Map<string, number[]>> {
  const pids = (await fs.readdir(PROC).catch(() => [])).filter((name) => /^\d+$/.test(name));
  const found = new Map<string, number[]>();
  await Promise.all(
    pids.map(async (pid) => {
      const port = cdpPortOfMcpArgs(await readArgs(pid));
      const parent = port === null ? null : await parentOf(pid);
      const tab = parent ? mcpConfigNameOfArgs(await readArgs(parent)) : null;
      if (port !== null && tab) {
        found.set(tab, [...new Set([...(found.get(tab) ?? []), port])]);
      }
    })
  );
  return found;
}
