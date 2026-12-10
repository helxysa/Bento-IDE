/** Nome do arquivo aberto, a partir do título da janela do Theia. */
export function extractFileNameFromTheiaTitle(rawTitle: string): string | null {
  const parts = rawTitle
    .split(/\s+[—-]\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== 'Bento IDE');
  if (parts.length >= 2) {
    return parts[0] ?? null;
  }
  return null;
}
