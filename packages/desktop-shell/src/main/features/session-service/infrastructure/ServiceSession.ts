import fs from 'node:fs/promises';
import { type ConsoleOpener, type OpenConsole } from './ConsoleOpener';
import { followFile } from './followFile';
import { SessionScreen } from './SessionScreen';
import { startingFolder } from './startingFolder';
import { type ServiceMessage, type SessionInfo, type SessionLaunch, type SessionStep, type SessionView, type TerminalSize } from './sessionProtocol';

/** O mesmo tamanho em que o tmux abre uma sessão sem ninguém ligado. */
const FIRST_SIZE: TerminalSize = { cols: 80, rows: 24 };
/** Texto ainda não mostrado a partir do qual o programa espera, e o que basta para ele seguir. */
const PAUSE_AT = 100_000;
const RESUME_AT = 10_000;
/** Terminal como novo: o programa encerrado à força não desfaz a tela cheia, o mouse nem o cursor escondido. */
const FRESH_TERMINAL = '\x1b[?25h\x1bc';

/** Quem está vendo a sessão. */
export interface SessionViewer {
  send(message: ServiceMessage): void;
  /** Quanto ainda falta sair para ele. */
  backlog(): number;
  isOpen(): boolean;
}

export interface ServiceSessionDeps {
  readonly openConsole: ConsoleOpener;
  readonly windowsBuild: number;
  /** A sessão acabou e não fica na lista. */
  readonly gone: () => void;
}

/** Uma sessão viva: os programas dela, a tela guardada e quem está vendo. */
export class ServiceSession {
  private readonly screen: SessionScreen;
  private readonly viewers = new Set<SessionViewer>();
  private console: OpenConsole | null = null;
  private stopFollowing: (() => void) | null = null;
  private folder: string;
  private size: TerminalSize;
  private resized: Promise<void> = Promise.resolve();
  private step = -1;
  private alive = true;
  private closed = false;
  private unshown = 0;
  private paused = false;
  private lastActivity = Date.now();

  public constructor(
    /** Trocado quando outros programas entram no lugar: o que ainda chegar dos antigos é ignorado. */
    private launch: SessionLaunch,
    private readonly deps: ServiceSessionDeps
  ) {
    this.size = { ...FIRST_SIZE, cols: launch.firstCols ?? FIRST_SIZE.cols };
    this.screen = new SessionScreen(this.size, deps.windowsBuild);
    this.folder = launch.cwd;
  }

  public async start(): Promise<void> {
    const { replayFile, intro = '', follow } = this.launch;
    const replay = replayFile ? await fs.readFile(replayFile, 'utf8').catch(() => '') : '';
    this.print(`${replay}${intro}`);
    if (follow) {
      this.stopFollowing = followFile(follow, (text) => this.print(text), () => this.finish(0));
      return;
    }
    const { folder, notice } = await startingFolder(this.launch);
    this.folder = folder;
    this.print(notice);
    await this.openNext(0);
  }

  public info(): SessionInfo {
    return {
      name: this.launch.name,
      alive: this.alive,
      pid: this.console?.pid ?? null,
      atShell: this.alive && this.launch.steps.length > 0 && this.step === this.launch.steps.length - 1,
      title: this.screen.title,
      lastActivityEpochSec: Math.floor(this.lastActivity / 1000)
    };
  }

  public text(): Promise<string> {
    return new Promise((resolve) => this.screen.write('', () => resolve(this.screen.text())));
  }

  public view(): Promise<SessionView> {
    const claudeConfigDir = this.launch.env['CLAUDE_CONFIG_DIR'] ?? null;
    return new Promise((resolve) => this.screen.write('', () => resolve({ screen: this.screen.visibleText(), claudeConfigDir })));
  }

  /** Outros programas no lugar dos que rodam, na mesma tela e com quem a vê ainda ligado. */
  public async respawn(steps: ReadonlyArray<SessionStep>, endOld: () => Promise<void>): Promise<void> {
    this.launch = { ...this.launch, steps };
    this.step = -1;
    this.alive = true;
    this.console?.close();
    this.console = null;
    await endOld();
    this.output(FRESH_TERMINAL);
    await this.openNext(0);
  }

  /** Manda a tela e, dali em diante, tudo o que chegar, sem perder nem repetir nada no meio. */
  public async attach(viewer: SessionViewer, size: TerminalSize = this.size): Promise<void> {
    await this.resize(size);
    this.screen.write('', () => {
      if (this.closed) {
        viewer.send({ exit: 0 });
        return;
      }
      viewer.send({ result: this.screen.restoreText() });
      if (viewer.isOpen()) {
        this.viewers.add(viewer);
      }
    });
  }

  public detach(viewer: SessionViewer): void {
    this.viewers.delete(viewer);
    this.balance();
  }

  public write(data: string): void {
    this.lastActivity = Date.now();
    this.console?.write(data);
  }

  /** Termina quando a tela guardada já está no tamanho novo. */
  public resize(size: TerminalSize): Promise<void> {
    if (size.cols !== this.size.cols || size.rows !== this.size.rows) {
      this.size = size;
      // Um de cada vez: com dois pedidos no ar não dá para saber de qual é o redesenho que chega.
      this.resized = this.resized.then(() => this.fit(size));
    }
    return this.resized;
  }

  private fit(size: TerminalSize): Promise<void> | void {
    if (this.closed || size !== this.size) {
      return;
    }
    if (!this.console) {
      this.screen.resize(size);
      return;
    }
    const fitted = this.screen.resizeWithConsole(size);
    try {
      this.console.resize(size);
    } catch {
      // O programa acabou de sair: o seguinte já abre neste tamanho.
    }
    return fitted;
  }

  /** Fecha o console; os processos soltos dele são de quem chamou. */
  public close(): void {
    this.closed = true;
    this.alive = false;
    this.stopFollowing?.();
    this.console?.close();
    this.console = null;
    this.farewell(0);
    // Depois de quem ainda esperava a vez na tela.
    this.screen.write('', () => this.screen.dispose());
  }

  /** O programa está esperando quem vê (ou a tela) alcançar? */
  public balance(): void {
    const load = Math.max(this.unshown, ...[...this.viewers].map((viewer) => viewer.backlog()));
    if (!this.paused && load > PAUSE_AT) {
      this.paused = true;
      this.console?.pause();
    } else if (this.paused && load < RESUME_AT) {
      this.paused = false;
      this.console?.resume();
    }
  }

  private print(text: string): void {
    if (text !== '') {
      this.output(text.replace(/\r?\n/g, '\r\n'));
    }
  }

  private output(data: string): void {
    if (this.closed) {
      return;
    }
    this.lastActivity = Date.now();
    this.unshown += data.length;
    this.screen.write(data, () => {
      this.unshown -= data.length;
      this.viewers.forEach((viewer) => viewer.send({ data }));
      this.balance();
    });
    this.balance();
  }

  private async openNext(lastCode: number): Promise<void> {
    const { launch, launch: { steps, env } } = this;
    const next = steps.findIndex((step, index) => index > this.step && !(step.afterFailure === true && lastCode === 0));
    const step = steps[next];
    if (!step) {
      this.finish(lastCode);
      return;
    }
    this.step = next;
    this.print(step.notice === undefined ? '' : `\n${step.notice}\n\n`);
    try {
      const opened = await this.deps.openConsole({ ...step, cwd: this.folder, env, size: this.size, cursor: await this.cursor() });
      this.use(opened, launch);
    } catch (error: unknown) {
      if (launch !== this.launch) {
        return;
      }
      this.print(`\nNão deu para abrir ${step.program}: ${error instanceof Error ? error.message : 'erro desconhecido'}\n`);
      await this.openNext(1);
    }
  }

  private use(opened: OpenConsole, launch: SessionLaunch): void {
    if (this.closed || launch !== this.launch) {
      opened.close();
      return;
    }
    this.console = opened;
    this.paused = false;
    // O tamanho pode ter mudado enquanto o console abria.
    opened.resize(this.size);
    opened.onData((data) => void (launch === this.launch && this.output(data)));
    opened.onExit((code) => {
      if (launch === this.launch) {
        this.console = null;
        void this.openNext(code);
      }
    });
  }

  private cursor(): Promise<{ row: number; column: number } | null> {
    return new Promise((resolve) => this.screen.write('', () => resolve(this.screen.cursor())));
  }

  private finish(code: number): void {
    if (this.closed) {
      return;
    }
    this.print((this.launch.outro ?? '').replace('{code}', String(code)));
    this.alive = false;
    this.console = null;
    if (!this.launch.keepOutputOnExit) {
      // Quem ainda está se ligando também recebe o fim.
      this.closed = true;
      this.farewell(code);
      this.deps.gone();
    }
  }

  private farewell(code: number): void {
    this.viewers.forEach((viewer) => viewer.send({ exit: code }));
    this.viewers.clear();
  }
}
