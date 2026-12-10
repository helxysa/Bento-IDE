import { type ToolsSettingsDto } from '@bento/core-domain';

/** Estado compartilhado: o globo da barra reage na hora quando o modal muda o navegador. */
let current: ToolsSettingsDto | null = null;
const listeners = new Set<(settings: ToolsSettingsDto) => void>();

export function publishToolsSettings(settings: ToolsSettingsDto): void {
  current = settings;
  listeners.forEach((listener) => listener(settings));
}

export function toolsSettingsSnapshot(): ToolsSettingsDto | null {
  return current;
}

export function subscribeToolsSettings(listener: (settings: ToolsSettingsDto) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
