import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';

/**
 * Lado do Theia na conversa com o serviço de sessões do Windows. O protocolo é de
 * `desktop-shell/.../session-service/infrastructure/sessionProtocol.ts`: mudou lá, mude aqui (o teste
 * liga este lado no serviço de verdade).
 */
const PROTOCOL_VERSION = 1;

export interface SessionServiceAddress {
  readonly pipe: string;
  readonly tokenFile: string;
}

/** O app diz onde o serviço atende; null: as sessões desta máquina são do tmux. */
export function sessionServiceOf(env: Readonly<Record<string, string | undefined>>): SessionServiceAddress | null {
  const [pipe, tokenFile] = [env['BENTO_SESSION_PIPE'], env['BENTO_SESSION_TOKEN_FILE']];
  return pipe && tokenFile ? { pipe, tokenFile } : null;
}

export interface SessionViewEvents {
  onData(text: string): void;
  /** Uma vez só; `problem` diz por que não dá para ver a sessão (null: ela acabou ou a view fechou). */
  onEnd(problem: string | null): void;
}

type FromService = { readonly data: string } | { readonly result: unknown } | { readonly exit: number } | { readonly error: string };

/** Apaga tela, histórico e modos: o que vem depois é a tela inteira. */
const BLANK = '\x1bc';

/** Com que o Theia cria o terminal quando ainda não mediu o painel. */
const UNMEASURED = { cols: 80, rows: 24 };

const encode = (message: object): string => `${JSON.stringify(message)}\n`;

export interface FirstLook {
  readonly name: string;
  readonly cols: number;
  readonly rows: number;
}

/** Mostra a sessão `name`: primeiro a tela de agora, depois tudo o que chegar. */
export class SessionView {
  private readonly nonce = crypto.randomBytes(16).toString('hex');
  private readonly socket: net.Socket;
  /** O que a pessoa fizer antes de os dois lados se reconhecerem espera aqui. */
  private readonly waiting: string[];
  /** A sessão, enquanto o Theia não mediu o painel; null depois. */
  private unmeasured: string | null;
  private repeated = false;
  private trusted = false;
  private ended = false;
  private pending = '';

  public constructor(
    private readonly address: SessionServiceAddress,
    first: FirstLook,
    private readonly events: SessionViewEvents
  ) {
    const keepSize = first.cols === UNMEASURED.cols && first.rows === UNMEASURED.rows;
    this.unmeasured = keepSize ? first.name : null;
    // Passar pelo tamanho provisório faria o Claude escrever a conversa inteira de novo.
    this.waiting = [encode({ op: 'attach', ...first, keepSize })];
    this.socket = net.connect(address.pipe);
    this.socket.setEncoding('utf8');
    this.socket.on('data', (chunk: string) => this.read(chunk));
    this.socket.on('error', () => this.end('O serviço de sessões não está aberto.'));
    this.socket.on('close', () => this.end('O serviço de sessões fechou.'));
    this.socket.write(encode({ version: PROTOCOL_VERSION, nonce: this.nonce }));
  }

  public write(data: string): void {
    this.send({ op: 'write', data });
  }

  /** Na primeira medida do painel a tela vem inteira de novo: a outra pode ter chegado num terminal já de outro tamanho. */
  public resize(cols: number, rows: number): void {
    const name = this.unmeasured;
    if (name === null) {
      this.send({ op: 'resize', cols, rows });
    } else if (!this.repeated && cols === UNMEASURED.cols && rows === UNMEASURED.rows) {
      // O Theia repete o tamanho provisório ao ligar o terminal; na segunda vez é o painel que mede isso.
      this.repeated = true;
    } else {
      this.unmeasured = null;
      this.send({ op: 'attach', name, cols, rows });
    }
  }

  /** Deixa de ver; a sessão continua. */
  public close(): void {
    this.end(null);
  }

  private send(message: object): void {
    if (this.trusted) {
      this.socket.write(encode(message));
    } else {
      this.waiting.push(encode(message));
    }
  }

  private read(chunk: string): void {
    const lines = (this.pending + chunk).split('\n');
    this.pending = lines.pop() ?? '';
    try {
      lines.forEach((line) => this.ended || this.receive(JSON.parse(line) as FromService));
    } catch {
      this.end('A resposta do serviço de sessões não faz sentido.');
    }
  }

  private receive(message: FromService): void {
    if (!this.trusted) {
      this.greet(message as object);
    } else if ('data' in message) {
      this.events.onData(message.data);
    } else if ('result' in message) {
      this.events.onData(`${BLANK}${String(message.result)}`);
    } else {
      this.end('error' in message ? message.error : null);
    }
  }

  private greet(greeting: { readonly version?: unknown; readonly nonce?: unknown; readonly proof?: unknown }): void {
    const token = fs.readFileSync(this.address.tokenFile, 'utf8');
    const proofOf = (side: string): string => crypto.createHmac('sha256', token).update(`${side}:${this.nonce}:${String(greeting.nonce)}`).digest('hex');
    // Pipe com o mesmo nome aberto por outro programa: nada é dito a ele.
    if (greeting.proof !== proofOf('service')) {
      this.end('Quem atende não é o serviço de sessões do Bento.');
    } else if (greeting.version !== PROTOCOL_VERSION) {
      this.end('O serviço de sessões aberto é de outra versão do Bento. Feche e abra o Bento para trocar.');
    } else {
      this.trusted = true;
      this.socket.write(encode({ proof: proofOf('client') }) + this.waiting.join(''));
    }
  }

  private end(problem: string | null): void {
    if (!this.ended) {
      this.ended = true;
      this.socket.destroy();
      this.events.onEnd(problem);
    }
  }
}
