import { describe, expect, it, vi } from 'vitest';
import type { TerminalLink } from '@theia/terminal/lib/browser/terminal-link-provider';
import { isExplicitHttpLink, routeHttpLinks } from './terminalExternalLinks.js';

const linkFor = (line: string, text: string, handle = vi.fn()): TerminalLink => ({ startIndex: line.indexOf(text), length: text.length, handle });

describe('links do terminal: só http/https vão para fora', () => {
  it('reconhece http e https explícitos', () => {
    expect(isExplicitHttpLink('https://exemplo.com')).toBe(true);
    expect(isExplicitHttpLink('HTTP://exemplo.com')).toBe(true);
    expect(isExplicitHttpLink('localhost:3000')).toBe(false);
    expect(isExplicitHttpLink('file:///a.ts')).toBe(false);
    expect(isExplicitHttpLink('javascript:alert(1)')).toBe(false);
    expect(isExplicitHttpLink('app/mcp/tools/x.ts:12')).toBe(false);
  });

  it('clique no https chama o navegador externo; o link original não roda', async () => {
    const line = 'Veja https://docs.exemplo.com/a?b=1 agora';
    const original = linkFor(line, 'https://docs.exemplo.com/a?b=1');
    const openExternal = vi.fn();
    const [routed] = routeHttpLinks(line, [original], openExternal);
    await routed?.handle();
    expect(openExternal).toHaveBeenCalledWith('https://docs.exemplo.com/a?b=1');
    expect(original.handle).not.toHaveBeenCalled();
  });

  it('localhost sem esquema e qualquer outro link ficam como estão', async () => {
    const line = 'rode em localhost:3000 e abra src/a.ts:3';
    const localhost = linkFor(line, 'localhost:3000');
    const file = linkFor(line, 'src/a.ts:3');
    const openExternal = vi.fn();
    const routed = routeHttpLinks(line, [localhost, file], openExternal);
    expect(routed).toEqual([localhost, file]);
    await routed[1]?.handle();
    expect(file.handle).toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
  });
});
