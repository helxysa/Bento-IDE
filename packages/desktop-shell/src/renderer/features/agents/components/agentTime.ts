/** "agora", "há 40 s", "há 5 min", "há 2 h" a partir de um instante ISO. */
export function agoLabel(iso: string | null, now: number): string | null {
  if (!iso) {
    return null;
  }
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 5) {
    return 'agora';
  }
  if (seconds < 60) {
    return `há ${seconds} s`;
  }
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `há ${minutes} min` : `há ${Math.round(minutes / 60)} h`;
}
