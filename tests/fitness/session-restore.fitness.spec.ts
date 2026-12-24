import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './fitness-helpers';
import { productionSources } from './fitness-sources';

const POLICY = 'packages/core-domain/src/features/task-tabs/domain/RestorePolicy.ts';
const USE_CASE = 'packages/core-domain/src/features/task-tabs/application/RestoreAfterRebootUseCase.ts';
const HISTORY = 'packages/desktop-shell/src/main/features/command-mirror/infrastructure/CommandHistory.ts';
const IPC = 'packages/desktop-shell/src/main/features/command-mirror/ipc/CommandMirrorIpcController.ts';
const TMUX_ADAPTER = 'packages/desktop-shell/src/main/features/task-tabs/infrastructure/TmuxCliSessionAdapter.ts';

const read = (rel: string): string => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

describe('FF-41: volta depois de reiniciar o computador (R65)', () => {
  it('só dois lugares do main rodam um comando de novo: o clique (IPC) e a restauração', () => {
    const callers = productionSources()
      .filter((file) => !file.rel.includes('bento-theia-extension') && !/\.spec\.tsx?$/.test(file.rel) && /\.rerun\(/.test(file.content))
      .map((file) => file.rel)
      .sort();
    expect(callers).toEqual([USE_CASE, IPC].sort());
  });

  it('nada religa sozinho sem a marca e sem passar por canAutoRestart', () => {
    const useCase = read(USE_CASE);
    const autoCalls = [...useCase.matchAll(/\.rerun\(/g)].length;
    expect(autoCalls).toBe(1);
    expect(useCase).toMatch(/for \(const (\w+) of autoRestartable\(\w+\)\) \{\s*[^}]*\.rerun\(tab\.id, \1\)/);
    expect(read(POLICY)).toMatch(/record\.autoRestart === true && canAutoRestart\(record\.command\)/);
  });

  it('a marca "Religar sozinho" nunca fica true quando canAutoRestart recusa', () => {
    const history = read(HISTORY);
    expect(history).toMatch(/on && !canAutoRestart\(found\.command\)/);
    expect(history).toMatch(/start\.autoRestart === true && canAutoRestart\(start\.command\)/);
  });

  it('restaura só depois de reiniciar e nunca sobrescreve sessão que existe', () => {
    const useCase = read(USE_CASE);
    expect(useCase).toMatch(/if \(rebooted && options\.enabled\)/);
    expect(useCase).toMatch(/existing\.has\(snapshot\.sessionName\)/);
    expect(read(TMUX_ADAPTER)).toMatch(/public async ensureSession\([^)]*\): Promise<void> \{\s*if \(await this\.hasSession\(request\.sessionName\)\) \{\s*return;/);
  });

  it('opção nova do tmux vai com -q: o CI e muita máquina têm tmux 3.2 (Ubuntu 22.04)', () => {
    const options = [...read(TMUX_ADAPTER).matchAll(/'set-option', ((?:(?!';'|\)).)*)/g)].map((match) => match[1] ?? '');
    expect(options.length).toBeGreaterThan(0);
    const known = new Set(['remain-on-exit']);
    const risky = options.filter((args) => !args.includes("'-q'") && ![...known].some((name) => args.includes(`'${name}', 'on'`)));
    expect(risky).toEqual([]);
  });
});
