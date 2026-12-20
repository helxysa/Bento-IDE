import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { type ChangedFileDto } from '../../../../shared/contracts/changed-files-ipc';

const execFileAsync = promisify(execFile);
/** Arquivo maior que isto não ganha cores no editor (comparar ficaria lento). */
const MAX_BYTES = 1024 * 1024;

/**
 * Conteúdo do arquivo no último commit, para o editor pintar o que mudou: novo = vazio (tudo
 * verde); alterado = `git show HEAD:./arquivo` na pasta dele; apagado ou já commitado = null.
 */
export class GitHeadContentAdapter {
  public constructor(private readonly gitBinary: string = '/usr/bin/git') {}

  public async read(file: ChangedFileDto): Promise<string | null> {
    if (file.status === 'created') {
      return '';
    }
    if (file.status !== 'modified') {
      return null;
    }
    try {
      const { stdout } = await execFileAsync(
        this.gitBinary,
        ['-C', path.dirname(file.path), 'show', `HEAD:./${path.basename(file.path)}`],
        { maxBuffer: MAX_BYTES, encoding: 'utf8' }
      );
      return stdout;
    } catch {
      // Fora de git, sem HEAD, arquivo grande demais ou ainda não versionado.
      return null;
    }
  }
}
