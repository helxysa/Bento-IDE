import { type AppRestartGateway } from '@bento/core-domain';

export interface ElectronAppRestartDeps {
  readonly runningVersion: () => string;
  readonly pendingVersion: () => string | null;
  readonly ensureInstallable: () => Promise<void>;
  /** Instala a versão baixada; devolve se o instalador vai reabrir o app sozinho. */
  readonly installPending: () => boolean;
  /** Encerra o que é do Bento (views, Theia, navegadores) sem matar as sessões tmux. */
  readonly shutdown: () => void;
  /** `app.relaunch` do Electron; só fora do AppImage. */
  readonly relaunch: () => void;
  /** Abre o AppImage depois que este processo sair. */
  readonly reopen: (execPath: string, args: ReadonlyArray<string>) => void;
  readonly exit: (code: number) => void;
  readonly env: NodeJS.ProcessEnv;
  readonly argv: ReadonlyArray<string>;
  /** Caminho do AppImage novo quando a instalação mudou o nome do arquivo; null = o mesmo `APPIMAGE`. */
  readonly installedPath: () => string | null;
  /** O Portable não se troca sozinho, e o antivírus pode barrar o instalador. */
  readonly updatesByHand: () => boolean;
  readonly openDownloadPage: () => void;
}

/**
 * "Reiniciar agora" (R75): encerra sem matar o tmux (Claude e terminais seguem vivos e as abas voltam),
 * instala a versão baixada e abre de novo pelo arquivo novo. Encerra antes porque o instalador do
 * Windows fecha à força o Bento que demora a sair.
 */
export class ElectronAppRestartAdapter implements AppRestartGateway {
  public constructor(private readonly deps: ElectronAppRestartDeps) {}

  public runningVersion(): string {
    return this.deps.runningVersion();
  }

  public pendingVersion(): string | null {
    return this.deps.pendingVersion();
  }

  public ensureInstallable(): Promise<void> {
    return this.deps.ensureInstallable();
  }

  public restart(): void {
    this.deps.shutdown();
    const reopens = this.deps.installPending();
    if (!reopens) {
      this.startAgain();
    }
    this.deps.exit(0);
  }

  public updatesByHand(): boolean {
    return this.deps.updatesByHand();
  }

  public openDownloadPage(): void {
    this.deps.openDownloadPage();
  }

  /**
   * No AppImage o `process.execPath` aponta para a montagem em /tmp, que some ao sair: o app novo abre
   * pelo arquivo do AppImage (o novo, se o nome mudou). Fora dele, o padrão do Electron.
   */
  private startAgain(): void {
    const appImage = this.deps.installedPath() ?? this.deps.env['APPIMAGE'];
    if (appImage) {
      this.deps.reopen(appImage, this.deps.argv.slice(1));
    } else {
      this.deps.relaunch();
    }
  }
}
