import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Token por aba: `<tabId>.<hmac>`. O segredo fica num arquivo 0600 e não muda entre execuções,
 * então sessões do Claude que continuam vivas no tmux seguem válidas depois de reiniciar o app.
 */
export class McpIdentity {
  private secret: Buffer | null = null;

  public constructor(private readonly secretPath: string) {}

  public async issueToken(tabId: string): Promise<string> {
    return `${tabId}.${this.sign(await this.loadSecret(), tabId)}`;
  }

  /** Devolve o id da aba se o token é legítimo; null caso contrário. */
  public async verify(token: string): Promise<string | null> {
    const separator = token.lastIndexOf('.');
    if (separator <= 0) {
      return null;
    }
    const tabId = token.slice(0, separator);
    const expected = Buffer.from(this.sign(await this.loadSecret(), tabId));
    const received = Buffer.from(token.slice(separator + 1));
    return received.length === expected.length && timingSafeEqual(received, expected) ? tabId : null;
  }

  private sign(secret: Buffer, tabId: string): string {
    return createHmac('sha256', secret).update(tabId).digest('hex');
  }

  private async loadSecret(): Promise<Buffer> {
    if (this.secret) {
      return this.secret;
    }
    try {
      this.secret = Buffer.from((await fs.readFile(this.secretPath, 'utf-8')).trim(), 'hex');
    } catch {
      this.secret = randomBytes(32);
      await fs.mkdir(path.dirname(this.secretPath), { recursive: true, mode: 0o700 });
      await fs.writeFile(this.secretPath, this.secret.toString('hex'), { mode: 0o600 });
    }
    return this.secret;
  }
}
