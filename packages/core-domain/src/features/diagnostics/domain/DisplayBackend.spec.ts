import { describe, expect, it } from 'vitest';
import { displayBackend } from './DisplayBackend';

const wayland = { XDG_SESSION_TYPE: 'wayland' };

describe('displayBackend', () => {
  it('a flag --ozone-platform vence', () => {
    expect(displayBackend(['bento', '--ozone-platform=wayland'], wayland, 'linux')).toBe('wayland');
    expect(displayBackend(['bento', '--ozone-platform=x11'], { ...wayland, ELECTRON_OZONE_PLATFORM_HINT: 'wayland' }, 'linux')).toBe('xwayland');
  });

  it('sem a flag, vale a dica do argumento e depois a da variável, só em sessão Wayland', () => {
    expect(displayBackend(['bento', '--ozone-platform-hint=auto'], wayland, 'linux')).toBe('wayland');
    expect(displayBackend(['bento'], { ...wayland, ELECTRON_OZONE_PLATFORM_HINT: 'wayland' }, 'linux')).toBe('wayland');
    expect(displayBackend(['bento', '--ozone-platform-hint=x11'], { ...wayland, ELECTRON_OZONE_PLATFORM_HINT: 'wayland' }, 'linux')).toBe('xwayland');
    expect(displayBackend(['bento', '--ozone-platform-hint=auto'], { XDG_SESSION_TYPE: 'x11' }, 'linux')).toBe('x11');
  });

  it('padrão do Electron 35: XWayland em sessão Wayland, X11 fora dela, nativo fora do Linux', () => {
    expect(displayBackend(['bento'], wayland, 'linux')).toBe('xwayland');
    expect(displayBackend(['bento'], {}, 'linux')).toBe('x11');
    expect(displayBackend(['bento'], {}, 'darwin')).toBe('native');
  });
});
