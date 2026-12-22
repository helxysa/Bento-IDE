/** Tags de lembrete do workspace: curtas, sem repetir (maiúsculas não contam) e poucas por workspace. */
export const MAX_REMINDER_LENGTH = 30;
export const MAX_REMINDERS = 8;

/** Lista limpa: espaços colapsados, vazias e repetidas fora, cada uma cortada e no máximo `MAX_REMINDERS`. */
export function normalizeReminders(list: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of list) {
    const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_REMINDER_LENGTH).trim();
    const key = text.toLocaleLowerCase();
    if (text.length > 0 && !seen.has(key)) {
      seen.add(key);
      result.push(text);
    }
  }
  return result.slice(0, MAX_REMINDERS);
}
