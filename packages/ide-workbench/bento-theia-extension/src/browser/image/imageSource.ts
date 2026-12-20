/** Regras puras do visualizador de imagem (sem Theia), para testar sem janela. */

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);

/** Igual ao PDF: acima do editor de texto (100) e do preview de Markdown (200). */
export const IMAGE_OPEN_PRIORITY = 500;

/** Acima disso a aba mostra o aviso em vez de decodificar a imagem (não trava o editor). */
export const IMAGE_MAX_BYTES = 50 * 1024 * 1024;

export function isImagePath(scheme: string, extension: string): boolean {
  return scheme === 'file' && IMAGE_EXTENSIONS.has(extension.toLowerCase());
}

/** SVG também é texto: a aba ganha o ícone de ver o código. */
export function isSvgPath(extension: string): boolean {
  return extension.toLowerCase() === '.svg';
}

export type ImageProblem = 'missing' | 'directory' | 'too-big' | 'corrupt';

export function imageProblemMessage(problem: ImageProblem, fileName: string): string {
  switch (problem) {
    case 'missing':
      return `Arquivo não encontrado: ${fileName}.`;
    case 'directory':
      return `${fileName} é uma pasta, não uma imagem.`;
    case 'too-big':
      return `${fileName} passa de ${IMAGE_MAX_BYTES / 1024 / 1024} MB e não é aberto aqui, para não travar o editor.`;
    case 'corrupt':
      return `Não foi possível mostrar ${fileName}. O arquivo pode estar corrompido.`;
  }
}
