import { type TabMemoryDto } from '@bento/core-domain';

/** "820 MB" ou "1,4 GB" a partir de bytes. */
export function formatMemory(bytes: number): string {
  const mb = bytes / 1024 ** 2;
  return mb < 1024 ? `${Math.round(mb)} MB` : `${(mb / 1024).toFixed(1).replace('.', ',')} GB`;
}

/** Dica com as partes da aba; parte zerada não aparece, editor fechado aparece (explica o número menor). */
export function memoryHint(memory: TabMemoryDto): string {
  const parts: Array<[string, number]> = [
    ['Claude e MCPs', memory.claude],
    ['Navegador', memory.browser],
    ['Terminal', memory.terminal],
    [memory.commandTerminalCount === 1 ? '1 terminal de comando' : `${memory.commandTerminalCount} terminais de comando`, memory.commandTerminals],
    ['Soltos', memory.detached]
  ];
  const shown = parts.filter(([, bytes]) => bytes > 0).map(([label, bytes]) => `${label} ${formatMemory(bytes)}`);
  shown.push(memory.view === null ? 'Editor fechado' : `Editor ${formatMemory(memory.view)}`);
  return `Memória: ${shown.join(' · ')}`;
}
