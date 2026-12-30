export interface PreparedTabTools {
  /** Entra no `--settings` do Claude da aba. */
  readonly settings: Readonly<Record<string, unknown>>;
  readonly mcpConfigFile: string | null;
  readonly fingerprint: string;
}

export interface ClaudeTabTools {
  prepare(tab: { readonly tabId: string; readonly workspaceDirectory: string }, configDir: string | null): Promise<PreparedTabTools>;
  /** O Claude nasceu agora com estas extensões. */
  launched(tabId: string, fingerprint: string): Promise<void>;
}
