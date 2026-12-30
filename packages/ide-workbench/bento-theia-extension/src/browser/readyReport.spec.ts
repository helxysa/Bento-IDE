import { describe, expect, it } from 'vitest';
import { reportReady } from './readyReport.js';

describe('reportReady', () => {
  it('avisa só depois de dois quadros desenhados', () => {
    const frames: Array<() => void> = [];
    const sent: string[] = [];
    reportReady('ide', { reportReady: (stage) => sent.push(stage) }, (frame) => frames.push(frame));
    expect(sent).toEqual([]);
    frames.shift()!();
    expect(sent).toEqual([]);
    frames.shift()!();
    expect(sent).toEqual(['ide']);
  });

  it('fora do app (sem ponte) não faz nada', () => {
    const frames: Array<() => void> = [];
    reportReady('cli', undefined, (frame) => frames.push(frame));
    frames.shift()!();
    expect(() => frames.shift()!()).not.toThrow();
  });
});
