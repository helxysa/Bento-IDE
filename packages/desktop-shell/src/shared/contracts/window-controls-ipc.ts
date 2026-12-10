export const WINDOW_CONTROLS_IPC_CHANNELS = {
  MINIMIZE: 'bento:window:minimize',
  TOGGLE_MAXIMIZE: 'bento:window:toggle-maximize',
  CLOSE: 'bento:window:close'
} as const;

export interface WindowControlsBridgeApi {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  close(): Promise<void>;
}
