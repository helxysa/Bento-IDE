/** O pedaço do `autoUpdater` (electron-updater) que o Bento usa. */
export interface ReleaseUpdater {
  isUpdaterActive(): boolean;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
  install(isSilent: boolean, isForceRunAfter: boolean): boolean;
}

export interface GithubReleaseUpdateDeps {
  readonly updater: ReleaseUpdater;
  /** Liga o aviso de "versão baixada" do updater. */
  readonly onDownloaded: (listener: (version: string) => void) => void;
  /** Notificação do sistema; o clique chama `onClick`. */
  readonly notify: (body: string, onClick: () => void) => void;
  readonly logError: (message: string) => void;
  /** Release rápida ligada em Ferramentas (lida a cada volta, sem reiniciar). */
  readonly hotRelease?: () => Promise<boolean>;
  /** De quanto em quanto tempo olha se é hora de procurar. */
  readonly intervalMs?: number;
  readonly now?: () => number;
}

const SIX_HOURS = 6 * 60 * 60 * 1000;
/** Release rápida: a volta do relógio, e cada volta procura. */
const HOT_MS = 3 * 60 * 1000;

/**
 * Atualização pelas Releases do GitHub: procura ao abrir e a cada 6 h (3 min com a release rápida), baixa em segundo plano e
 * instala ao fechar o Bento (ou na hora, pelo clique na notificação). Só age no AppImage.
 */
export class GithubReleaseUpdateAdapter {
  private downloaded = false;
  private lastCheck = 0;
  private timer: NodeJS.Timeout | null = null;

  public constructor(private readonly deps: GithubReleaseUpdateDeps) {}

  public start(): void {
    if (!this.deps.updater.isUpdaterActive()) {
      return;
    }
    this.deps.onDownloaded((version) => {
      this.downloaded = true;
      this.deps.notify(`Versão ${version} baixada. Clique para reiniciar e atualizar.`, () => {
        this.deps.updater.quitAndInstall(true, true);
      });
    });
    this.check();
    this.timer = setInterval(() => void this.tick(), this.deps.intervalMs ?? HOT_MS);
    this.timer.unref();
  }

  /**
   * O Bento sai com `app.exit`, que pula o evento `quit` em que o electron-updater instalaria
   * sozinho: por isso a instalação é chamada aqui, antes de sair. Síncrona.
   */
  public installPending(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.downloaded) {
      this.downloaded = false;
      this.deps.updater.install(true, false);
    }
  }

  /** Com a release rápida, procura a cada volta; sem ela, só depois de 6 h da última vez. */
  private async tick(): Promise<void> {
    const hot = await (this.deps.hotRelease?.() ?? Promise.resolve(false)).catch(() => false);
    if (hot || this.time() - this.lastCheck >= SIX_HOURS) {
      this.check();
    }
  }

  private time(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private check(): void {
    this.lastCheck = this.time();
    this.deps.updater.checkForUpdates().catch((error: unknown) => {
      this.deps.logError(error instanceof Error ? error.message : String(error));
    });
  }
}
