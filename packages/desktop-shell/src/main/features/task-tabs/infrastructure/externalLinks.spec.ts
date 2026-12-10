import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BENTO_EXTERNAL_FRAME, decideWindowOpen, safeExternalUrl } from './externalLinks';

const fromTerminal = (url: string) => decideWindowOpen({ url, frameName: BENTO_EXTERNAL_FRAME });

describe('links externos do terminal do Claude', () => {
  it('https e http abrem no navegador do sistema', () => {
    expect(fromTerminal('https://docs.anthropic.com/pt/claude-code?x=1#y')).toEqual({ action: 'external', url: 'https://docs.anthropic.com/pt/claude-code?x=1#y' });
    expect(fromTerminal('http://localhost:3000/app')).toEqual({ action: 'external', url: 'http://localhost:3000/app' });
  });

  it('file:, javascript:, ssh:, caminho de arquivo e URL malformada não abrem externo', () => {
    for (const url of ['file:///etc/passwd', 'javascript:alert(1)', 'ssh://host', 'app/mcp/tools/x.ts', '/home/dev/a.pdf', 'https://', 'http//sem-dois-pontos.com', 'data:text/html,oi']) {
      expect(fromTerminal(url)).toEqual({ action: 'deny' });
    }
  });

  it('caractere de controle, espaço ou usuário:senha embutido são recusados', () => {
    expect(safeExternalUrl('https://exemplo.com/\u0000x')).toBeNull();
    expect(safeExternalUrl('https://exemplo.com/a b')).toBeNull();
    expect(safeExternalUrl('https://exemplo.com\n.evil')).toBeNull();
    expect(safeExternalUrl('https://user:senha@exemplo.com')).toBeNull();
  });

  it('qualquer outro window.open (sem o nome do terminal) segue como sempre', () => {
    expect(decideWindowOpen({ url: 'https://exemplo.com', frameName: '' })).toEqual({ action: 'default' });
    expect(decideWindowOpen({ url: 'https://exemplo.com', frameName: '_blank' })).toEqual({ action: 'default' });
  });

  it('a extensão do Theia usa o mesmo nome de janela', () => {
    const theia = path.resolve(__dirname, '../../../../../../ide-workbench/bento-theia-extension/src/browser/terminalExternalLinks.ts');
    expect(fs.readFileSync(theia, 'utf-8')).toContain(`'${BENTO_EXTERNAL_FRAME}'`);
  });
});
