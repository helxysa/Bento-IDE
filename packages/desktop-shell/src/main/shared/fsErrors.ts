/** Erro de "arquivo não existe" do Node (ENOENT): repositórios JSON tratam como registro vazio. */
export function isFileNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT';
}
