import { type PageTargetInfo, pageActivityUrl } from '@bento/core-domain';
import { CdpConnection, type CdpEvent } from './CdpConnection';

const CHANGE_EVENTS = new Set(['Target.targetCreated', 'Target.targetInfoChanged']);

/**
 * Observa, sem screencast e sem anexar em página nenhuma, quando o Claude abre ou navega uma
 * página no navegador da aba. Conexão CDP própria: não interfere no Playwright nem na transmissão.
 */
export class BrowserActivityObserver {
  private readonly urls = new Map<string, string>();

  private constructor(
    private readonly cdp: CdpConnection,
    private readonly onActivity: (url: string) => void
  ) {}

  public static async open(wsUrl: string, onActivity: (url: string) => void): Promise<BrowserActivityObserver> {
    const cdp = await CdpConnection.open(wsUrl);
    const observer = new BrowserActivityObserver(cdp, onActivity);
    cdp.onEvent((event) => observer.handle(event));
    await cdp.send('Target.setDiscoverTargets', { discover: true });
    return observer;
  }

  public close(): void {
    this.cdp.close();
  }

  private handle(event: CdpEvent): void {
    if (event.method === 'Target.targetDestroyed') {
      this.urls.delete(String(event.params.targetId));
      return;
    }
    const info = (event.params as { targetInfo?: PageTargetInfo }).targetInfo;
    if (!CHANGE_EVENTS.has(event.method) || !info) {
      return;
    }
    const url = pageActivityUrl(info, this.urls.get(info.targetId));
    this.urls.set(info.targetId, info.url);
    if (url) {
      this.onActivity(url);
    }
  }
}
