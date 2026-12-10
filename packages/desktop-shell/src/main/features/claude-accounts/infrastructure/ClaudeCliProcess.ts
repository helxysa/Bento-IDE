import { spawn } from 'node:child_process';

export interface ExecClaudeRequest {
  readonly binaryPath: string;
  readonly args: ReadonlyArray<string>;
  readonly cwd: string;
  readonly env: Readonly<Record<string, string>>;
  readonly onStdoutLine?: (line: string) => void;
}

export type ExecClaudeCliFn = (
  request: ExecClaudeRequest
) => Promise<{ readonly stdout: string; readonly stderr: string }>;

export function defaultExecClaude(
  request: ExecClaudeRequest
): Promise<{ readonly stdout: string; readonly stderr: string }> {
  const { binaryPath, args, cwd, env, onStdoutLine } = request;
  return new Promise((resolve, reject) => {
    const child = spawn(binaryPath, [...args], {
      cwd,
      env: { ...env },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    // Limite de INATIVIDADE: cada linha recebida (ação do Claude) reinicia a contagem.
    const armTimer = () =>
      setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Tempo limite excedido (180s sem atividade) aguardando o Claude Code.'));
      }, 180_000);
    let timer = armTimer();
    let pending = '';

    child.stdout.setEncoding('utf-8');
    child.stderr.setEncoding('utf-8');
    child.stdout.on('data', (chunk: string) => {
      stdoutChunks.push(chunk);
      clearTimeout(timer);
      timer = armTimer();
      pending += chunk;
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      lines.forEach((line) => onStdoutLine?.(line));
    });
    child.stderr.on('data', (chunk: string) => stderrChunks.push(chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      // Última linha sem '\n' ficaria presa em `pending`; se for o `result`, o parser nunca o veria.
      if (pending.length > 0) {
        onStdoutLine?.(pending);
        pending = '';
      }
      const stdout = stdoutChunks.join('');
      const stderr = stderrChunks.join('');
      if (code !== 0) {
        const err = new Error(`Claude Code encerrou com código ${code ?? 'desconhecido'}.`) as Error & {
          stderr?: string;
        };
        err.stderr = stderr;
        reject(err);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}
