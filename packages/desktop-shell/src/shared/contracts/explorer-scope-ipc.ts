/**
 * Canal da view do Theia de cada aba para o main: quais pastas o explorador mostra.
 * Arquivo só do preload da view (o da janela não pode importar o mesmo módulo, FF-14).
 */
export const EXPLORER_SCOPE_IPC_CHANNELS = {
  GET: 'bento:explorer:scope',
  CHANGED_EVENT: 'bento:explorer:scope-changed'
} as const;

/** `window.bentoExplorer` na view do Theia de cada aba. */
export interface IdeExplorerBridgeApi {
  /** Pastas visíveis, relativas à pasta da aba; `null` = todas. */
  scope(): Promise<ReadonlyArray<string> | null>;
  onChange(listener: () => void): () => void;
}
