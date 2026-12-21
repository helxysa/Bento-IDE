import { ContainerModule } from '@theia/core/shared/inversify';
import {
  ShellProcess,
  ShellProcessFactory,
  ShellProcessOptions
} from '@theia/terminal/lib/node/shell-process.js';
import { BentoClaudeMultiAccountRouter } from './claude-router/BentoClaudeMultiAccountRouter.js';
import { pythonShellEnv } from './tmux-terminal/PythonShellEnv.js';
import { TmuxSessionResolver } from './tmux-terminal/TmuxSessionResolver.js';

function applyClaudeRoutingEnv(
  baseEnv: { [key: string]: string | null } | undefined,
  router: BentoClaudeMultiAccountRouter
): { [key: string]: string | null } {
  const nextEnv: { [key: string]: string | null } = { ...(baseEnv ?? {}) };
  const routing = router.resolveActiveRouting();
  for (const removedKey of routing.removedEnvKeys) {
    nextEnv[removedKey] = null;
  }
  for (const [key, value] of Object.entries(routing.envOverrides)) {
    nextEnv[key] = value;
  }
  return nextEnv;
}

/** Shell sem sessão tmux do Bento: o virtualenv do projeto vem daqui (a sessão tmux já nasce com ele, R52). */
function withPythonEnv(
  cwd: string | undefined,
  env: { [key: string]: string | null }
): { [key: string]: string | null } {
  return cwd ? { ...env, ...pythonShellEnv(cwd, { ...process.env, ...env }) } : env;
}

/** Terminais do Claude (`*_claude`) e dos comandos dele (`*_cmd<n>`) já chegam com o `tmux attach`: não reescrever. */
function isClaudeSessionAttach(options: ShellProcessOptions): boolean {
  const args = Array.isArray(options.args) ? options.args : [];
  return (
    options.shell?.endsWith('/tmux') === true &&
    args.includes('attach-session') &&
    args.some((arg) => /_(claude|cmd\d+)$/.test(arg))
  );
}

export default new ContainerModule((_bind, _unbind, _isBound, rebind) => {
  const tmuxResolver = new TmuxSessionResolver();
  const claudeRouter = new BentoClaudeMultiAccountRouter();

  rebind(ShellProcessFactory).toFactory((ctx) => (options: ShellProcessOptions) => {
    if (isClaudeSessionAttach(options)) {
      const claudeChild = ctx.container.createChild();
      claudeChild.bind(ShellProcessOptions).toConstantValue(options);
      return claudeChild.get(ShellProcess);
    }
    const cwd = typeof options.rootURI === 'string' ? options.rootURI : undefined;
    const sessionName = cwd ? tmuxResolver.resolveSessionForDirectory(cwd) : null;
    const routedEnv = applyClaudeRoutingEnv(options.env, claudeRouter);

    const effectiveOptions: ShellProcessOptions = sessionName
      ? {
          ...options,
          env: routedEnv,
          shell: '/usr/bin/tmux',
          args: ['-S', tmuxResolver.getSocketPath(), 'attach-session', '-t', sessionName]
        }
      : { ...options, env: withPythonEnv(cwd, routedEnv) };

    const child = ctx.container.createChild();
    child.bind(ShellProcessOptions).toConstantValue(effectiveOptions);
    return child.get(ShellProcess);
  });
});
