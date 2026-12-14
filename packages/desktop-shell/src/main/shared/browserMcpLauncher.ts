/**
 * Lançador estável do MCP do Playwright (`bento-browser`) no executável: fica fora da montagem
 * temporária do AppImage, então um Claude que sobrevive ao Bento consegue religar o MCP.
 */
export const BROWSER_MCP_LAUNCHER_FILE = 'bento-browser-mcp.cjs';
