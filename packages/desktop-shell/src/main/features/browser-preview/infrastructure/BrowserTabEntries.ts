import path from 'node:path';
import { type BrowserPreviewStateDto, debugPortForTab, nextFreeDebugPort, stoppedState } from '@bento/core-domain';
import { type BrowserActivityObserver } from './BrowserActivityObserver';
import { type CdpConnection } from './CdpConnection';
import { type BrowserEndpoint, HeadlessBrowserProcess } from './HeadlessBrowserProcess';
import { type LazyCdpProxy } from './LazyCdpProxy';
import { type ScreencastSession } from './ScreencastSession';

export interface BrowserTabEntry {
  readonly process: HeadlessBrowserProcess;
  /** Porta fixa da aba; o Chromium escuta numa porta interna e o proxy liga as duas. */
  readonly port: number;
  proxy: LazyCdpProxy | null;
  /** Portas antigas que um Claude vivo ainda chama (de antes de a porta da aba mudar): mesmo navegador. */
  readonly aliases: LazyCdpProxy[];
  /** Subida em andamento: chamadas simultâneas (proxy, ▶) esperam a mesma, sem 2º Chromium. */
  starting: Promise<string> | null;
  endpoint: BrowserEndpoint | null;
  state: BrowserPreviewStateDto;
  watch: { readonly cdp: CdpConnection; readonly session: ScreencastSession } | null;
  observer: BrowserActivityObserver | null;
}

export interface BrowserTabEntriesDeps {
  readonly findBinary: () => Promise<string | null>;
  /** Pasta privada onde ficam os perfis temporários (um por aba). */
  readonly profileRoot: string;
  readonly resolvePortOffset: (tabId: string) => Promise<number | null>;
  /** Porta que o Claude vivo da aba já conhece; vale mais que a calculada pelo `portOffset`. */
  readonly storedPort?: (tabId: string) => Promise<number | null>;
}

/**
 * Navegador de cada aba (processo, porta, proxy, transmissão). A porta é escolhida uma vez por
 * aba: a que o Claude dela já conhece, senão `39300 + portOffset`, pulando as de outras abas.
 */
export class BrowserTabEntries extends Map<string, BrowserTabEntry> {
  /** Criação em andamento por aba: duas chamadas juntas não abrem dois proxies. */
  private readonly creating = new Map<string, Promise<BrowserTabEntry>>();

  public constructor(private readonly deps: BrowserTabEntriesDeps) {
    super();
  }

  public async getOrCreate(tabId: string): Promise<BrowserTabEntry> {
    const existing = this.get(tabId);
    if (existing) {
      return existing;
    }
    let pending = this.creating.get(tabId);
    if (!pending) {
      pending = this.create(tabId).finally(() => this.creating.delete(tabId));
      this.creating.set(tabId, pending);
    }
    return pending;
  }

  private async create(tabId: string): Promise<BrowserTabEntry> {
    const [binary, portOffset, stored] = await Promise.all([
      this.deps.findBinary(),
      this.deps.resolvePortOffset(tabId),
      this.deps.storedPort?.(tabId).catch(() => null) ?? null
    ]);
    if (!binary) {
      throw new Error('Chromium não encontrado. Rode `npx playwright install chromium` ou defina BENTO_BROWSER_PATH.');
    }
    if (portOffset === null) {
      throw new Error('Aba não encontrada.');
    }
    const profileDir = path.join(this.deps.profileRoot, tabId.replace(/[^A-Za-z0-9_-]/g, '_'));
    const process = new HeadlessBrowserProcess({ binary, port: 0, profileDir });
    const port = nextFreeDebugPort(stored ?? debugPortForTab(portOffset), this.takenPorts());
    const entry: BrowserTabEntry = {
      process,
      port,
      proxy: null,
      aliases: [],
      starting: null,
      endpoint: null,
      state: stoppedState(tabId),
      watch: null,
      observer: null
    };
    this.set(tabId, entry);
    return entry;
  }

  /** Portas já usadas por alguma aba (principal e apelidos). */
  public takenPorts(): number[] {
    return [...this.values()].flatMap((item) => [item.port, ...item.aliases.map((alias) => alias.port)]);
  }
}
