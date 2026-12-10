/** Métodos que as ferramentas do MCP podem pedir ao editor (ponte com o Theia). */
export const IDE_BRIDGE_METHODS = [
  'openFile',
  'getActiveEditor',
  'getOpenFiles',
  'getSelection',
  'getActiveFileContent',
  'revealFile',
  'showDiff',
  'startEdit',
  'awaitEdit',
  'getDiagnostics',
  'executeCommand'
] as const;
export type IdeBridgeMethod = (typeof IDE_BRIDGE_METHODS)[number];
