import path from 'node:path';
import { type ProgramCall } from '@bento/core-domain';
import { type ProgramLookup } from './programLookup';

/** Quem instalou o script foi o npm, então o Node está no PATH; não é um script do Bento (R39). */
const INSTALLED_NODE = 'node';

/** Como abrir, sem shell, o que o `ProgramLookup` achou: script do Node vai pelo Node. */
export function programCall(file: string, args: ReadonlyArray<string>): ProgramCall {
  return /\.[cm]?js$/i.test(file) ? { program: INSTALLED_NODE, args: [file, ...args] } : { program: file, args };
}

/**
 * O mesmo, pronto para o `spawn`: sempre com o caminho completo. No Windows, o nome sozinho abriria
 * primeiro um `node.exe` da pasta em que o comando roda, que pode ser a de um repositório.
 */
export async function locatedCall(programs: ProgramLookup, file: string, args: ReadonlyArray<string>): Promise<ProgramCall> {
  const call = programCall(file, args);
  const program = path.isAbsolute(call.program) ? call.program : await programs.find(call.program);
  if (!program) {
    throw new Error(`O programa "${call.program}" não foi encontrado nesta máquina.`);
  }
  return { program, args: call.args };
}
