import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createViewCover } from './viewCover';

/** Cobertura da view do IDE: os cenários O1 a O6 da matriz do CLI. */
describe('createViewCover', () => {
  let calls: string[] = [];
  let shots = 0;
  let answer: (() => void) | null = null;
  let slow = false;

  const cover = () =>
    createViewCover({
      capture: () => {
        shots += 1;
        return slow ? new Promise((resolve) => (answer = () => resolve('foto'))) : Promise.resolve('foto');
      },
      setCovered: async (covered) => void calls.push(covered ? 'cobre' : 'mostra'),
      onSnapshot: (snapshot) => void calls.push(snapshot ? 'foto' : 'sem foto')
    });

  beforeEach(() => {
    calls = [];
    shots = 0;
    slow = false;
    vi.useFakeTimers();
  });
  afterEach(() => void vi.useRealTimers());

  it('só mostra de novo quando o último overlay fecha', async () => {
    const view = cover();
    const menu = view.hold();
    const modal = view.hold();
    menu();
    menu();
    await vi.runAllTimersAsync();
    expect(calls).toEqual(['foto', 'cobre']);
    modal();
    await vi.runAllTimersAsync();
    expect(calls).toEqual(['foto', 'cobre', 'mostra', 'sem foto']);
  });

  it('um que fecha e outro que abre em seguida não mostram a view no meio', async () => {
    const view = cover();
    const palette = view.hold();
    await vi.runAllTimersAsync();
    palette();
    view.hold();
    await vi.runAllTimersAsync();
    expect(calls).toEqual(['foto', 'cobre']);
    expect(shots).toBe(1);
  });

  it('foto que chega depois de tudo fechado não esconde a view', async () => {
    slow = true;
    const view = cover();
    view.hold()();
    await vi.runAllTimersAsync();
    answer?.();
    await vi.runAllTimersAsync();
    expect(calls).toEqual(['mostra', 'sem foto']);
  });

  it('a página que sai libera tudo', async () => {
    const view = cover();
    view.hold();
    await vi.runAllTimersAsync();
    view.dispose();
    await vi.runAllTimersAsync();
    expect(calls).toEqual(['foto', 'cobre', 'mostra', 'sem foto']);
  });
});
