import { type AppUpdateStatusDto } from '@bento/core-domain';

/** "Depois" vale até o app fechar: na abertura seguinte, se a versão ainda estiver pendente, o aviso volta. */
const dismissedVersions = new Set<string>();

export function dismissUpdate(version: string): void {
  dismissedVersions.add(version);
}

/** Versão a anunciar no chip; null = nada (em dia, ou a pessoa disse "Depois" para esta versão). */
export function versionToAnnounce(status: AppUpdateStatusDto | null): string | null {
  const pending = status?.pending ?? null;
  return pending && pending !== status?.running && !dismissedVersions.has(pending) ? pending : null;
}

export function restartTooltip(status: AppUpdateStatusDto, pending: string): string {
  return `Rodando a v${status.running}. Reiniciar instala a v${pending} e reabre nesta aba; Claude e terminais continuam rodando.`;
}
