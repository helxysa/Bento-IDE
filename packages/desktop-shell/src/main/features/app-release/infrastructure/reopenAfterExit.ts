import { spawn } from 'node:child_process';

/**
 * Espera o Bento sair (`$1`), solta os descritores herdados e vira o programa pedido. O fd 3 é o
 * keepalive da montagem do AppImage que está fechando: herdado, ela nunca seria desmontada (o
 * `app.relaunch` fechava todos). Se o Bento não sair em 1 minuto, desiste: reabrir muito depois
 * surpreenderia a pessoa.
 */
const WAIT_AND_EXEC = [
  'i=0',
  'while kill -0 "$1" 2>/dev/null; do i=$((i+1)); [ "$i" -gt 600 ] && exit 1; sleep 0.1; done',
  'shift',
  'for f in /proc/$$/fd/*; do n=${f##*/}; [ "$n" -gt 2 ] && exec {n}>&-; done',
  'exec "$@"'
].join('; ');

/** `bash`: o `sh` (dash) não fecha descritor de dois dígitos. */
export const REOPEN_SHELL = '/bin/bash';

/** Argumentos do shell: caminho e argumentos vão como parâmetros, nunca dentro do script. */
export function reopenCommand(execPath: string, args: ReadonlyArray<string>, parentPid: number): string[] {
  return ['-c', WAIT_AND_EXEC, 'sh', String(parentPid), execPath, ...args];
}

/**
 * Reabre o AppImage sem `app.relaunch`: o filho dele nasce com `NoNewPrivs`, o `fusermount` não ganha
 * privilégio e a montagem falha ("Cannot mount AppImage"). O `spawn` do Node não liga essa trava.
 */
export function reopenAfterExit(execPath: string, args: ReadonlyArray<string>, parentPid: number): void {
  spawn(REOPEN_SHELL, reopenCommand(execPath, args, parentPid), { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}
