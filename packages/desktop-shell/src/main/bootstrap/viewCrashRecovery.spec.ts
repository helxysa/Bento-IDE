import { describe, expect, it, vi } from 'vitest';
import { childGone, watchViewCrash } from './viewCrashRecovery';

interface Details {
  readonly reason: string;
  readonly exitCode: number;
}

function setup() {
  let gone: (event: unknown, details: Details) => void = () => undefined;
  let clock = 0;
  const contents = {
    on: (_event: 'render-process-gone', listener: typeof gone) => {
      gone = listener;
    },
    isDestroyed: vi.fn(() => false)
  };
  const deps = { log: vi.fn(), reload: vi.fn(), warn: vi.fn(), now: () => clock };
  watchViewCrash(contents, deps);
  return {
    contents,
    deps,
    crash: (atMinute: number, reason = 'crashed') => {
      clock = atMinute * 60_000;
      gone({}, { reason, exitCode: 133 });
    }
  };
}

describe('tela que cai', () => {
  it('registra o motivo e o código, e recarrega', () => {
    const { deps, crash } = setup();
    crash(0, 'oom');
    expect(deps.log).toHaveBeenCalledWith({ reason: 'oom', exitCode: 133 });
    expect(deps.reload).toHaveBeenCalledTimes(1);
    expect(deps.warn).not.toHaveBeenCalled();
  });

  it('saída limpa não é queda', () => {
    const { deps, crash } = setup();
    crash(0, 'clean-exit');
    expect(deps.log).not.toHaveBeenCalled();
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('a terceira em 5 minutos não recarrega e avisa', () => {
    const { deps, crash } = setup();
    crash(0);
    crash(1);
    crash(4);
    expect(deps.reload).toHaveBeenCalledTimes(2);
    expect(deps.warn).toHaveBeenCalledTimes(1);
    expect(deps.log).toHaveBeenCalledTimes(3);
  });

  it('depois de 5 minutos a conta volta', () => {
    const { deps, crash } = setup();
    crash(0);
    crash(1);
    crash(6);
    expect(deps.reload).toHaveBeenCalledTimes(3);
    expect(deps.warn).not.toHaveBeenCalled();
  });

  it('tela já destruída fica só registrada', () => {
    const { contents, deps, crash } = setup();
    contents.isDestroyed.mockReturnValue(true);
    crash(0, 'killed');
    expect(deps.log).toHaveBeenCalled();
    expect(deps.reload).not.toHaveBeenCalled();
    expect(deps.warn).not.toHaveBeenCalled();
  });
});

describe('processo filho que cai', () => {
  it('registra tipo, motivo e código; saída limpa não', () => {
    const log = vi.fn();
    childGone({ type: 'GPU', reason: 'clean-exit', exitCode: 0 }, log);
    childGone({ type: 'Utility', reason: 'crashed', exitCode: 5, name: 'Network Service' }, log);
    expect(log.mock.calls).toEqual([[{ type: 'Utility', reason: 'crashed', exitCode: 5, name: 'Network Service' }]]);
  });
});
