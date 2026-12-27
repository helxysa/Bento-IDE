import net from 'node:net';

export interface LazyCdpProxyOptions {
  /** Porta fixa da aba (a que vai no `--cdp-endpoint` do MCP). */
  readonly port: number;
  /** Sobe o navegador se preciso e devolve a porta interna de depuração. */
  readonly ensureTarget: () => Promise<number>;
  /** Chamado uma vez por período sem tráfego (quem chama decide se para o navegador). */
  readonly onIdle: () => void;
  /** O cliente (MCP do Claude) mandou um comando; no máximo um aviso a cada `ACTIVITY_NOTICE_MS`. */
  readonly onClientActivity?: () => void;
  readonly idleMs?: number;
  readonly checkEveryMs?: number;
}

export const DEFAULT_IDLE_MS = 15 * 60 * 1000;
const DEFAULT_CHECK_MS = 60 * 1000;
export const ACTIVITY_NOTICE_MS = 3000;

/**
 * Porta fixa da aba que só sobe o Chromium na primeira conexão (HTTP `/json/*` e o WebSocket do CDP
 * passam por aqui, byte a byte). Sem tráfego por `idleMs`, avisa `onIdle`.
 */
export class LazyCdpProxy {
  private readonly server: net.Server;
  private readonly sockets = new Set<net.Socket>();
  private lastTrafficAt = Date.now();
  private lastActivityNoticeAt = 0;
  private timer: NodeJS.Timeout | null = null;

  public constructor(private readonly options: LazyCdpProxyOptions) {
    this.server = net.createServer((client) => void this.handle(client));
  }

  public get port(): number {
    return this.options.port;
  }

  /** Há quanto tempo não passa nada por esta porta. */
  public get idleForMs(): number {
    return Date.now() - this.lastTrafficAt;
  }

  public async listen(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: NodeJS.ErrnoException) =>
        reject(error.code === 'EADDRINUSE' ? Object.assign(new Error(`A porta ${this.options.port} já está em uso por outro processo.`), { code: error.code }) : error);
      this.server.once('error', onError);
      this.server.listen(this.options.port, '127.0.0.1', () => {
        this.server.off('error', onError);
        resolve();
      });
    });
    this.lastTrafficAt = Date.now();
    this.timer = setInterval(() => this.checkIdle(), this.options.checkEveryMs ?? DEFAULT_CHECK_MS);
    this.timer.unref();
  }

  public close(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.sockets.forEach((socket) => socket.destroy());
    this.sockets.clear();
    this.server.close();
  }

  private checkIdle(): void {
    if (Date.now() - this.lastTrafficAt >= (this.options.idleMs ?? DEFAULT_IDLE_MS)) {
      // Avisa antes de zerar: quem decide parar ainda vê esta porta como ociosa.
      this.options.onIdle();
      this.lastTrafficAt = Date.now();
    }
  }

  private async handle(client: net.Socket): Promise<void> {
    this.track(client);
    // Pausado até o navegador subir: os bytes do cliente esperam no buffer, sem se perder.
    client.pause();
    try {
      const target = await this.options.ensureTarget();
      if (client.destroyed) {
        return;
      }
      const upstream = this.track(net.connect(target, '127.0.0.1'));
      client.once('close', () => upstream.destroy());
      upstream.once('close', () => client.destroy());
      client.pipe(upstream);
      upstream.pipe(client);
      for (const socket of [client, upstream]) {
        socket.on('data', () => {
          this.lastTrafficAt = Date.now();
        });
      }
      client.on('data', () => this.noticeActivity());
    } catch {
      client.destroy();
    }
  }

  /** Cada ferramenta do navegador chamada pelo Claude passa aqui (abre o Navegador da aba se fechado). */
  private noticeActivity(): void {
    const now = Date.now();
    if (now - this.lastActivityNoticeAt >= ACTIVITY_NOTICE_MS) {
      this.lastActivityNoticeAt = now;
      this.options.onClientActivity?.();
    }
  }

  private track(socket: net.Socket): net.Socket {
    this.sockets.add(socket);
    this.lastTrafficAt = Date.now();
    socket.on('error', () => socket.destroy());
    socket.once('close', () => this.sockets.delete(socket));
    return socket;
  }
}
