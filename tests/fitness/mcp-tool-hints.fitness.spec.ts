import { describe, expect, it } from 'vitest';
import { IDE_MCP_TOOLS } from '../../packages/desktop-shell/src/main/features/ide-mcp/application/IdeMcpTools';
import { TOOL_HINT_GROUPS } from '../../packages/desktop-shell/src/main/features/ide-mcp/application/toolHints';

describe('FF-39: toda ferramenta do bento-ide declara se só lê, se pode repetir ou se muda algo', () => {
  it('cada ferramenta está em exatamente um grupo; sempre carregadas são poucas e existem', () => {
    const { READ_ONLY, IDEMPOTENT, MUTATING, ALWAYS_LOAD } = TOOL_HINT_GROUPS;
    const names = IDE_MCP_TOOLS.map((tool) => tool.name);
    const unclassified = names.filter((name) => [READ_ONLY, IDEMPOTENT, MUTATING].filter((group) => group.has(name)).length !== 1);
    expect(unclassified).toEqual([]);
    const stale = [...READ_ONLY, ...IDEMPOTENT, ...MUTATING, ...ALWAYS_LOAD].filter((name) => !names.includes(name));
    expect(stale).toEqual([]);
    expect(ALWAYS_LOAD.size).toBeLessThanOrEqual(6);
  });
});
