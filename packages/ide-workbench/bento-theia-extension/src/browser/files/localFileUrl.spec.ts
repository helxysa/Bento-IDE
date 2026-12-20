import { describe, expect, it } from 'vitest';
import { localFileUrl } from './localFileUrl.js';

describe('endereço de arquivo local na aba do editor', () => {
  it('é o /file da mesma origem, com a URI codificada inteira (espaço, acento, #)', () => {
    expect(localFileUrl('file:///home/dev/Relatório final #2.pdf')).toBe(
      `/file?${encodeURIComponent('file:///home/dev/Relatório final #2.pdf')}`
    );
    expect(decodeURIComponent(localFileUrl('file:///a/b.png').slice('/file?'.length))).toBe('file:///a/b.png');
  });

  it('recusa o que não é arquivo local', () => {
    expect(() => localFileUrl('https://exemplo.com/a.pdf')).toThrow();
    expect(() => localFileUrl('file://servidor/a.png')).toThrow();
  });
});
