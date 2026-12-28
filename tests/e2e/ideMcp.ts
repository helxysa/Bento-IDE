import fs from 'node:fs/promises';
import path from 'node:path';
import { expect } from '@playwright/test';

export interface McpConfigFile {
  mcpServers: Record<string, { url: string; headers: { Authorization: string } }>;
}

type McpServer = McpConfigFile['mcpServers'][string];

/** MCP do IDE da aba: o arquivo nasce quando o Claude dela abre. */
export async function ideMcpOf(mcpDir: string, tabId: string): Promise<McpServer> {
  const file = path.join(mcpDir, `${tabId}.json`);
  await expect.poll(() => fs.access(file).then(() => true, () => false), { timeout: 15_000 }).toBe(true);
  return (JSON.parse(await fs.readFile(file, 'utf-8')) as McpConfigFile).mcpServers['bento-ide']!;
}

export async function callMcpTool(config: McpServer, name: string, args: unknown): Promise<{ text: string; isError: boolean }> {
  const response = await fetch(config.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...config.headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  });
  const body = (await response.json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
  return { text: body.result.content[0]!.text, isError: body.result.isError === true };
}

/** `create_worktree` do Claude da aba; devolve a pasta criada. */
export async function createWorktree(config: McpServer, task: string): Promise<string> {
  const created = await callMcpTool(config, 'create_worktree', { task });
  expect(created).toMatchObject({ isError: false });
  return (JSON.parse(created.text) as { directory: string }).directory;
}
