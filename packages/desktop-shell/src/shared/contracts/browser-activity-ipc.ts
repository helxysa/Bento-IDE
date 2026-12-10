/**
 * Atividade do navegador da aba para a janela principal (bolinha no globo). Fica fora de
 * browser-preview-ipc.ts porque aquele só pode ser importado pelo preload da view do Theia.
 */
export const BROWSER_ACTIVITY_IPC_CHANNELS = {
  EVENT: 'bento:browser:activity'
} as const;

export interface BrowserActivityDto {
  readonly tabId: string;
  /** true: o Claude abriu/navegou uma página que ninguém está vendo; false: a aba Navegador está aberta. */
  readonly unseen: boolean;
}

export interface BrowserActivityBridgeApi {
  onActivity(listener: (activity: BrowserActivityDto) => void): () => void;
}
