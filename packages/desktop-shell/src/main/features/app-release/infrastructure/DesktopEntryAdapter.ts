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
/** WM_CLASS que a janela do Electron anuncia: o `name` do package.json. */
export const WINDOW_CLASS = '@bento/desktop-shell';
/** Link na raiz do AppImage para o ícone, qualquer que seja o tamanho (o electron-builder escolhe a pasta). */
const ICON_IN_APPIMAGE = 'bento-ide.png';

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
    // Classe da janela = nome do pacote (não mudar o nome do app: mudaria a pasta de dados do Electron).
    `StartupWMClass=${WINDOW_CLASS}`,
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
    const iconPath = path.join(share, 'icons', 'bento-ide.png');
    const entryPath = path.join(share, 'applications', ENTRY_NAME);
    const entry = buildDesktopEntry(this.paths.appImage, iconPath);
    const icon = await fs.readFile(path.join(this.paths.appDir, ICON_IN_APPIMAGE));
    const [currentEntry, currentIcon] = await Promise.all([
      fs.readFile(entryPath, 'utf-8').catch(() => null),
      fs.readFile(iconPath).catch(() => null)
    ]);
    // O ícone também é comparado: uma versão nova pode trazer outro.
    if (currentEntry === entry && currentIcon?.equals(icon)) {
      return false;
    }
    await fs.mkdir(path.dirname(iconPath), { recursive: true });
    await fs.writeFile(iconPath, icon);
    await fs.mkdir(path.dirname(entryPath), { recursive: true });
    await fs.writeFile(entryPath, entry, { mode: 0o644 });
    return true;
  }
}
