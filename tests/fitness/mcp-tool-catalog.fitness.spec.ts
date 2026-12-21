import { describe, expect, it } from 'vitest';
import { IDE_MCP_TOOLS } from '../../packages/desktop-shell/src/main/features/ide-mcp/application/IdeMcpTools';
import { IDE_TOOL_GROUPS } from '../../packages/desktop-shell/src/renderer/features/tools-settings/components/mcpToolCatalog';

describe('FF-37: a tela Ferramentas mostra exatamente as ferramentas do bento-ide', () => {
  it('toda ferramenta servida aparece uma vez no catálogo, com resumo, e nada a mais', () => {
    const listed = IDE_TOOL_GROUPS.flatMap((group) => group.tools);
    expect(listed.map((tool) => tool.name).sort()).toEqual(IDE_MCP_TOOLS.map((tool) => tool.name).sort());
    expect(new Set(listed.map((tool) => tool.name)).size).toBe(listed.length);
    expect(listed.filter((tool) => tool.summary.trim().length < 8)).toEqual([]);
  });
});
