import { type TabMemoryParts } from '@bento/core-domain';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** Bytes em texto curto em português ("2,3 GB"); null vira "calculando…". */
export function formatBytes(bytes: number | null): string {
  if (bytes === null) {
    return 'calculando…';
  }
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 10 || unit === 0 ? 0 : 1;
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: digits })} ${UNITS[unit]}`;
}

/** Tempo no ar ("3 h", "12 min", "2 d"). */
export function formatUptime(startedAt: string | null, now: number): string {
  if (!startedAt) {
    return '';
  }
  const minutes = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 60_000));
  if (minutes < 60) {
    return `${minutes} min`;
  }
  return minutes < 60 * 24 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / (60 * 24))} d`;
}

/** Dica da RAM da pasta, por parte (o que dá para liberar fechando ou hibernando a aba). */
export function memoryPartsTitle(parts: TabMemoryParts | undefined): string {
  if (!parts) {
    return 'RAM dos processos da aba (terminal, Claude e navegador)';
  }
  const terminals = parts.commandTerminalCount === 1 ? '1 terminal de comando' : `${parts.commandTerminalCount} terminais de comando`;
  return [
    `Claude e MCPs: ${formatBytes(parts.claude)}`,
    `Navegador: ${formatBytes(parts.browser)}`,
    `${terminals}: ${formatBytes(parts.commandTerminals)}`,
    `Terminal: ${formatBytes(parts.terminal)}`,
    ...(parts.detached > 0 ? [`Soltos: ${formatBytes(parts.detached)}`] : [])
  ].join('\n');
}
