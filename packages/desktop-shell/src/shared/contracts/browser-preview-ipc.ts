import { type BrowserPreviewStateDto } from '@bento/core-domain';
import { type IpcResponse } from './ipc-response';

/**
 * Canais do navegador da aba, usados pela aba "Navegador" dentro do Theia (preload da view da
 * aba). O main descobre a aba pelo remetente: a view só controla o próprio navegador.
 * Este arquivo só pode ser importado pelo preload da view do Theia (não pelo preload da janela):
 * preloads com sandbox não carregam chunks compartilhados.
 */
export const BROWSER_PREVIEW_IPC_CHANNELS = {
  START: 'bento:browser:start',
  STOP: 'bento:browser:stop',
  STATE: 'bento:browser:state',
  WATCH: 'bento:browser:watch',
  UNWATCH: 'bento:browser:unwatch',
  NAVIGATE: 'bento:browser:navigate',
  FRAME_EVENT: 'bento:browser:frame',
  STATE_EVENT: 'bento:browser:state-changed'
} as const;

export interface BrowserFrameDto {
  readonly tabId: string;
  /** JPEG em base64, direto do screencast do Chromium. */
  readonly data: string;
  readonly url: string | null;
}

export interface BrowserWatchSize {
  readonly width: number;
  readonly height: number;
}

/** Exposto como `window.bentoBrowser` na view do Theia. */
export interface IdeBrowserBridgeApi {
  start(): Promise<IpcResponse<BrowserPreviewStateDto>>;
  stop(): Promise<IpcResponse<BrowserPreviewStateDto>>;
  state(): Promise<IpcResponse<BrowserPreviewStateDto>>;
  /** Transmite a página no tamanho da aba (o navegador headless é redimensionado para ele). */
  watch(size: BrowserWatchSize): Promise<IpcResponse<null>>;
  unwatch(): Promise<IpcResponse<null>>;
  /** Abre o endereço na página atual do navegador da aba (inicia o navegador se estiver parado). */
  navigate(url: string): Promise<IpcResponse<BrowserPreviewStateDto>>;
  onFrame(listener: (frame: BrowserFrameDto) => void): () => void;
  onState(listener: (state: BrowserPreviewStateDto) => void): () => void;
}
