import { describe, expect, it } from 'vitest';
import { oneAtATime } from './oneAtATime';

describe('oneAtATime', () => {
  it('volta demorada: as próximas esperam por ela em vez de empilhar; depois dela, ou de uma falha, segue', async () => {
    const finish: Array<(error?: Error) => void> = [];
    const poll = oneAtATime(() => new Promise<void>((resolve, reject) => void finish.push((error) => (error ? reject(error) : resolve()))));
    const first = poll();
    void poll();
    void poll();
    expect(finish).toHaveLength(1);
    finish[0]?.();
    await first;

    const second = poll();
    expect(finish).toHaveLength(2);
    finish[1]?.(new Error('caiu'));
    await expect(second).rejects.toThrow('caiu');
    void poll();
    expect(finish).toHaveLength(3);
  });
});
