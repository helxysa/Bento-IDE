export type BrowserPreviewStatus = 'stopped' | 'starting' | 'running' | 'error';

export interface BrowserPreviewStateDto {
  readonly tabId: string;
  readonly status: BrowserPreviewStatus;
  /** URL da página que está sendo transmitida; null sem página. */
  readonly url: string | null;
  readonly error: string | null;
}

export interface PageTargetInfo {
  readonly targetId: string;
  readonly type: string;
  readonly url: string;
}

export const BROWSER_DEBUG_PORT_BASE = 39300;
const MAX_PORT_OFFSET = 20000;

/** Porta de depuração fixa por aba: "parar e iniciar" volta na mesma porta e o MCP reencontra o navegador. */
export function debugPortForTab(portOffset: number): number {
  if (!Number.isInteger(portOffset) || portOffset < 0 || portOffset > MAX_PORT_OFFSET) {
    throw new Error('portOffset inválido para o navegador da aba.');
  }
  return BROWSER_DEBUG_PORT_BASE + portOffset;
}

/**
 * Primeira porta livre a partir da preferida. O `portOffset` é a posição da aba dentro do projeto,
 * então a "Aba 2" de dois projetos pede a mesma porta: sem isto o MCP de uma controlaria o navegador da outra.
 */
export function nextFreeDebugPort(preferred: number, taken: ReadonlyArray<number>): number {
  const used = new Set(taken);
  let port = preferred;
  while (used.has(port)) {
    port += 1;
  }
  return port;
}

export interface TabPortClaims {
  /** Portas que o MCP vivo do Claude da aba chama agora (lidas do processo). */
  readonly live: ReadonlyArray<number>;
  /** Porta gravada no `--mcp-config` da última abertura. */
  readonly stored: number | null;
  /** `39300 + portOffset`. */
  readonly base: number;
}

/**
 * Porta do navegador da aba. O que o Claude vivo da aba chama vale mais (é o que ele vai usar,
 * mesmo depois de o Bento reiniciar), depois a gravada; porta de outra aba nunca é tomada, senão o
 * Claude de uma aba controlaria o navegador da outra.
 */
export function chooseTabDebugPort(claims: TabPortClaims, taken: ReadonlyArray<number>): number {
  const used = new Set(taken);
  // A gravada primeiro se o Claude vivo também a chama (as outras viram apelidos do mesmo navegador).
  const storedIsLive = claims.stored !== null && claims.live.includes(claims.stored);
  const order = storedIsLive ? [claims.stored, ...claims.live] : [...claims.live, claims.stored];
  const own = order.find((port): port is number => port !== null && !used.has(port));
  return own ?? nextFreeDebugPort(claims.base, taken);
}

/** Página a transmitir: a mais nova (é onde o Playwright está agindo). Ordem = ordem de criação. */
export function pickScreencastTarget(targets: ReadonlyArray<PageTargetInfo>): PageTargetInfo | null {
  const pages = targets.filter((target) => target.type === 'page' && !target.url.startsWith('devtools://'));
  return pages.at(-1) ?? null;
}

export function stoppedState(tabId: string): BrowserPreviewStateDto {
  return { tabId, status: 'stopped', url: null, error: null };
}

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i;

/** O que a pessoa digitou na barra de endereço vira URL: localhost ganha http, o resto https. */
export function normalizeBrowserUrl(input: string): string | null {
  const text = input.trim();
  if (text.length === 0 || /\s/.test(text)) {
    return null;
  }
  if (SCHEME.test(text) && !/^[^:/]+:\d+/.test(text)) {
    return text;
  }
  return `${LOCAL_HOST.test(text) ? 'http' : 'https'}://${text}`;
}

const IDLE_URLS = new Set(['', 'about:blank']);

/** URL que o Claude abriu ou navegou numa página; null se não é atividade (página em branco, devtools, mesma URL). */
export function pageActivityUrl(target: PageTargetInfo, previousUrl: string | undefined): string | null {
  if (target.type !== 'page' || target.url === previousUrl) {
    return null;
  }
  if (IDLE_URLS.has(target.url) || target.url.startsWith('devtools://')) {
    return null;
  }
  return target.url;
}
