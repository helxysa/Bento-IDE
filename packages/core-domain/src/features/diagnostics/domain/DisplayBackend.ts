export type DisplayBackendName = 'wayland' | 'xwayland' | 'x11' | 'native';

function switchValue(argv: ReadonlyArray<string>, name: string): string | undefined {
  return argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

/**
 * Por onde a janela desenha, para os relatórios de fluidez (R64). Vale para o Electron 35, em que o
 * padrão no Linux é X11: a flag `--ozone-platform` vence a dica do argumento, que vence a variável.
 */
export function displayBackend(
  argv: ReadonlyArray<string>,
  env: Readonly<Record<string, string | undefined>>,
  platform: string
): DisplayBackendName {
  if (platform !== 'linux') {
    return 'native';
  }
  const waylandSession = env['XDG_SESSION_TYPE'] === 'wayland';
  const forced = switchValue(argv, 'ozone-platform');
  const hint = forced ?? switchValue(argv, 'ozone-platform-hint') ?? env['ELECTRON_OZONE_PLATFORM_HINT'];
  if (waylandSession && (hint === 'wayland' || hint === 'auto')) {
    return 'wayland';
  }
  return waylandSession ? 'xwayland' : 'x11';
}
