import fs from 'node:fs/promises';
import path from 'node:path';

export interface DesktopEntryPaths {
  /** Caminho do AppImage em uso (`APPIMAGE`). */
  readonly appImage: string;
  /** Raiz do AppImage montado (`APPDIR`), de onde sai o ícone. */
  readonly appDir: string;
  readonly homeDir: string;
}

const ENTRY_NAME = 'bento-ide.desktop';
const ICON_IN_APPIMAGE = path.join('usr', 'share', 'icons', 'hicolor', '256x256', 'apps', 'bento-ide.png');

export function buildDesktopEntry(appImage: string, iconPath: string): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Bento IDE',
    'Comment=IDE com abas por tarefa, Theia e Claude Code',
    `Exec="${appImage}" %U`,
    `Icon=${iconPath}`,
    'Terminal=false',
    'Categories=Development;',
    'StartupWMClass=Bento IDE',
    ''
  ].join('\n');
}

/**
 * AppImage não entra sozinho na busca de apps: o Bento grava o próprio `.desktop` (e o ícone) em
 * ~/.local/share. Roda a cada abertura e só reescreve se mudou (o AppImage pode ter sido movido).
 */
export class DesktopEntryAdapter {
  public constructor(private readonly paths: DesktopEntryPaths) {}

  /** true quando criou ou atualizou a entrada. */
  public async sync(): Promise<boolean> {
    const share = path.join(this.paths.homeDir, '.local', 'share');
    const iconPath = path.join(share, 'icons', 'hicolor', '256x256', 'apps', 'bento-ide.png');
    const entryPath = path.join(share, 'applications', ENTRY_NAME);
    const entry = buildDesktopEntry(this.paths.appImage, iconPath);
    const current = await fs.readFile(entryPath, 'utf-8').catch(() => null);
    if (current === entry) {
      return false;
    }
    await fs.mkdir(path.dirname(iconPath), { recursive: true });
    await fs.copyFile(path.join(this.paths.appDir, ICON_IN_APPIMAGE), iconPath);
    await fs.mkdir(path.dirname(entryPath), { recursive: true });
    await fs.writeFile(entryPath, entry, { mode: 0o644 });
    return true;
  }
}
