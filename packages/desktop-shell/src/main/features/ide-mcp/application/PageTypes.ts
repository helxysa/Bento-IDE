/** Tipos das ferramentas de página e vídeo (aqui para o ToolTypes usar sem import circular). */

export type ClickMode = 'auto' | 'dom' | 'real';

/** Alvo do clique: papel e nome acessível, texto visível ou seletor CSS (um deles). */
export type ClickTarget = { readonly role: string; readonly name?: string } | { readonly text: string } | { readonly selector: string };

export interface ClickRequest {
  readonly target: ClickTarget;
  readonly mode: ClickMode;
  readonly exact?: boolean;
  readonly nth?: number;
}

export interface ClickOutcome {
  readonly clicked: boolean;
  readonly method?: 'normal' | 'after-wait' | 'after-scroll' | 'forced' | 'dom' | undefined;
  readonly reason?: string | undefined;
  readonly covering?: string | undefined;
  readonly animating?: string | undefined;
  readonly matches?: number | undefined;
  readonly url?: string | undefined;
}

export interface ViewportOutcome {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly pages: number;
  readonly url: string;
}

/** Para onde rolar: topo, fim, alguns pixels (negativo sobe) ou até um texto. */
export type ScrollRequest = { readonly to: 'top' | 'bottom' } | { readonly pixels: number } | { readonly text: string };

export interface ScrollOutcome {
  readonly scrollY: number;
  readonly scrollHeight: number;
  readonly viewportHeight: number;
  readonly atBottom: boolean;
  /** `page` ou a tag do bloco que rolou (app de página única). */
  readonly container: string;
  readonly found?: boolean | undefined;
  readonly url: string;
}

/** Navegador desta aba, visto pelo Bento (não pelo bento-browser, que pode estar ligado em outro). */
export interface BrowserHereOutcome {
  readonly port: number;
  readonly url: string;
  readonly pages: number;
  /** Portas que o bento-browser do Claude desta aba chama (deveria ser só `port`). */
  readonly mcpPorts: ReadonlyArray<number>;
  /** Portas chamadas por bento-browsers de sessões em segundo plano do Claude (sem aba conhecida). */
  readonly backgroundPorts: ReadonlyArray<number>;
}

/** Página ativa do navegador da aba, lida num processo Node à parte (nunca no main). */
export interface PageGateway {
  click(tabId: string, request: ClickRequest): Promise<ClickOutcome>;
  viewport(tabId: string): Promise<ViewportOutcome>;
  scroll(tabId: string, request: ScrollRequest): Promise<ScrollOutcome>;
  /** Sobe o navegador da aba se preciso, mostra a aba Navegador e diz a quem o bento-browser está ligado. */
  here(tabId: string): Promise<BrowserHereOutcome>;
  close(tabId: string): Promise<void>;
}

export interface VideoSize {
  readonly width: number;
  readonly height: number;
}

/** Fatos do vídeo lidos pelo ffmpeg (`FfmpegVideoProbeAdapter`). */
export interface VideoFacts {
  readonly seconds: number | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly frames: number | null;
  readonly bytes: number;
  readonly samples: number;
  readonly distinct: number;
  readonly content: VideoSize | null;
}
