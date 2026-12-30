import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
/** Sem travar o índice só para ler; acento sem escape octal na saída; caminho com mais de 260 letras no Windows. */
const FIXED_CONFIG = ['--no-optional-locks', '-c', 'core.quotepath=false', '-c', 'core.longpaths=true'];

export interface GitCallOptions {
  readonly timeout?: number;
  readonly maxBuffer?: number;
  /** Troca o ambiente inteiro do git (ex.: sem prompt de senha). */
  readonly env?: NodeJS.ProcessEnv;
  /** Vai para a entrada padrão do git. */
  readonly input?: string;
  /** `latin1`: um caractere por byte, para cortar a saída por tamanho. */
  readonly encoding?: 'latin1';
}

/** Roda o git numa pasta e devolve o stdout; falha sobe com o `stderr` no erro. */
export type GitRunner = (cwd: string, args: ReadonlyArray<string>, options?: GitCallOptions) => Promise<string>;

/** Único lugar que chama o git: argumentos em lista (sem shell) e sem janela de console no Windows. */
export function createGitRunner(binary: string): GitRunner {
  return async (cwd, args, { input, ...options } = {}) => {
    const running = execFileAsync(binary, [...FIXED_CONFIG, '-C', cwd, ...args], { encoding: 'utf-8', windowsHide: true, ...options });
    if (input !== undefined) {
      // Git que sai sem ler tudo já falha pelo código de saída.
      running.child.stdin?.on('error', () => undefined);
      running.child.stdin?.end(input);
    }
    return (await running).stdout;
  };
}
