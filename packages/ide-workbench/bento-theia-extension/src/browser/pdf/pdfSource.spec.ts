import { describe, expect, it } from 'vitest';
import { isPdfPath, looksLikePdf, PDF_OPEN_PRIORITY, pdfProblemMessage } from './pdfSource.js';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('visualizador de PDF: regras', () => {
  it('só .pdf local (qualquer caixa) vai para o visualizador', () => {
    expect(isPdfPath('file', '.pdf')).toBe(true);
    expect(isPdfPath('file', '.PDF')).toBe(true);
    expect(isPdfPath('file', '.md')).toBe(false);
    expect(isPdfPath('http', '.pdf')).toBe(false);
  });

  it('prioridade acima do editor de texto (100) e do preview de Markdown (200)', () => {
    expect(PDF_OPEN_PRIORITY).toBeGreaterThan(200);
  });

  it('cabeçalho %PDF no primeiro KB; senão é corrompido/não é PDF', () => {
    expect(looksLikePdf(bytes('%PDF-1.7\n...'))).toBe(true);
    expect(looksLikePdf(bytes(`${' '.repeat(100)}%PDF-1.4`))).toBe(true);
    expect(looksLikePdf(bytes('<html>não é pdf</html>'))).toBe(false);
    expect(looksLikePdf(bytes(`${'x'.repeat(2000)}%PDF-1.4`))).toBe(false);
  });

  it('erro claro por tipo de problema', () => {
    expect(pdfProblemMessage('missing', 'a.pdf')).toBe('Arquivo não encontrado: a.pdf.');
    expect(pdfProblemMessage('not-pdf', 'a.pdf')).toContain('corrompido');
  });
});
