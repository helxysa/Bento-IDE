/** O que a tecla faz no campo de nome. Enter que fecha um acento (composição) não vale. */
export function tabNameKey(key: string, composing: boolean): 'confirm' | 'cancel' | null {
  if (composing) {
    return null;
  }
  return key === 'Enter' ? 'confirm' : key === 'Escape' ? 'cancel' : null;
}
