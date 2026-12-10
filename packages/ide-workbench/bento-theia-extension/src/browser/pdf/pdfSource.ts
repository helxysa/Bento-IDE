/** Regras puras do visualizador de PDF (sem Theia), para testar sem janela. */

/** Acima do editor de texto (100) e do preview de Markdown (200): `.pdf` sempre abre no visualizador. */
export const PDF_OPEN_PRIORITY = 500;

/** O PDF tem que dizer `%PDF-` no primeiro KB (a especificação permite lixo antes). */
export const PDF_HEADER_WINDOW = 1024;

export function isPdfPath(scheme: string, extension: string): boolean {
  return scheme === 'file' && extension.toLowerCase() === '.pdf';
}

/**
 * Endereço que o visualizador do Chromium carrega: o `GET /file?<uri>` do próprio backend do Theia
 * (mesma origem, cookie de conexão `SameSite=Strict`, `sendFile` com Range: não lê o arquivo
 * inteiro no renderer). Só a URI que a pessoa abriu entra no endereço.
 */
export function pdfSourceUrl(fileUri: string): string {
  if (!fileUri.startsWith('file:///')) {
    throw new Error(`Só arquivo local abre como PDF: ${fileUri}`);
  }
  return `/file?${encodeURIComponent(fileUri)}`;
}

export function looksLikePdf(head: Uint8Array): boolean {
  const text = String.fromCharCode(...head.subarray(0, PDF_HEADER_WINDOW));
  return text.includes('%PDF-');
}

export type PdfProblem = 'missing' | 'directory' | 'not-pdf' | 'unreadable';

export function pdfProblemMessage(problem: PdfProblem, fileName: string): string {
  switch (problem) {
    case 'missing':
      return `Arquivo não encontrado: ${fileName}.`;
    case 'directory':
      return `${fileName} é uma pasta, não um PDF.`;
    case 'not-pdf':
      return `${fileName} não parece um PDF válido (falta o cabeçalho %PDF). O arquivo pode estar corrompido.`;
    case 'unreadable':
      return `Não foi possível ler ${fileName}.`;
  }
}
