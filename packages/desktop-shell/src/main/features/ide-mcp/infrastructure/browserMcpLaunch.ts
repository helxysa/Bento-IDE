import path from 'node:path';
import { BROWSER_MCP_LAUNCHER_FILE } from '../../../shared/browserMcpLauncher';
import { type NodeRuntime } from '../../../shared/nodeRuntime';

/** Como o Claude sobe o MCP do navegador: comando, argumentos antes do `--cdp-endpoint` e ambiente. */
export interface BrowserMcpLaunch {
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  readonly env: Readonly<Record<string, string>>;
  /** Conteúdo do lançador a gravar em `launcherPath`; null = roda o `cli.js` direto. */
  readonly launcher: string | null;
}

export interface BrowserMcpLaunchInput {
  readonly env: NodeJS.ProcessEnv;
  /** `cli.js` do `@playwright/mcp` (fora do `app.asar`). */
  readonly cliPath: string;
  /** Onde o lançador estável fica (pasta de config do Bento). */
  readonly configDirectory: string;
  readonly node: NodeRuntime;
}

/** Código do lançador: acha o `cli.js` na montagem nova do AppImage e roda como se fosse ele. */
export function launcherSource(cliInsideAppDir: string): string {
  return [
    "'use strict';",
    "const path = require('node:path');",
    `const cli = path.join(process.env.APPDIR || '', ${JSON.stringify(cliInsideAppDir)});`,
    'process.argv.splice(1, 1, cli);',
    'require(cli);',
    ''
  ].join('\n');
}

/**
 * No AppImage o binário e o `cli.js` vivem numa montagem em `/tmp` que some quando aquele Bento
 * fecha; o Claude da aba continua vivo e, ao religar o MCP, chamaria um caminho que não existe.
 * Então o comando é o próprio arquivo do AppImage (caminho fixo), que monta a si mesmo, e o
 * lançador acha o `cli.js` pelo `APPDIR` dessa montagem nova. Fora do AppImage, nada muda.
 */
export function resolveBrowserMcpLaunch(input: BrowserMcpLaunchInput): BrowserMcpLaunch {
  const appImage = input.env['APPIMAGE']?.trim();
  const appDir = input.env['APPDIR']?.trim();
  const inside = appDir ? path.relative(appDir, input.cliPath) : '';
  if (appImage && appDir && inside && !inside.startsWith('..') && !path.isAbsolute(inside)) {
    return {
      command: appImage,
      args: [path.join(input.configDirectory, BROWSER_MCP_LAUNCHER_FILE)],
      env: { ELECTRON_RUN_AS_NODE: '1' },
      launcher: launcherSource(inside)
    };
  }
  return { command: input.node.command, args: [input.cliPath], env: input.node.env, launcher: null };
}
