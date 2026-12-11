import { describe, expect, it } from 'vitest';
import { CLAUDE_IMAGE_PASTE_KEY, shouldForwardImagePaste } from './claudeImagePaste.js';

describe('shouldForwardImagePaste', () => {
  it('print ou imagem copiada (só imagem): vira ^V para o Claude ler a imagem', () => {
    expect(shouldForwardImagePaste([{ kind: 'file', type: 'image/png' }])).toBe(true);
    expect(shouldForwardImagePaste([{ kind: 'string', type: 'text/html' }, { kind: 'file', type: 'image/jpeg' }])).toBe(true);
    expect(CLAUDE_IMAGE_PASTE_KEY).toBe('\u0016');
  });

  it('texto continua na colagem normal do terminal', () => {
    expect(shouldForwardImagePaste([{ kind: 'string', type: 'text/plain' }])).toBe(false);
    expect(shouldForwardImagePaste([{ kind: 'string', type: 'text/plain' }, { kind: 'file', type: 'image/png' }])).toBe(false);
  });

  it('vazio ou arquivo que não é imagem: não faz nada diferente', () => {
    expect(shouldForwardImagePaste([])).toBe(false);
    expect(shouldForwardImagePaste([{ kind: 'file', type: 'application/pdf' }])).toBe(false);
  });
});
