import { describe, expect, it } from 'vitest';
import { commandSessionsOverLimit } from './TabSessions';

const TAB = 'bento_proj_1_ab12';
const cmd = (n: number): string => `${TAB}_cmd${n}`;

describe('commandSessionsOverLimit', () => {
  it('até o limite nada fecha', () => {
    expect(commandSessionsOverLimit(TAB, [cmd(1), cmd(2)], new Set(), 2)).toEqual([]);
  });

  it('fecha os mais antigos pelo número, não pela ordem da lista', () => {
    expect(commandSessionsOverLimit(TAB, [cmd(12), cmd(3), cmd(10), cmd(4)], new Set(), 2)).toEqual([cmd(3), cmd(4)]);
  });

  it('terminados saem antes dos que ainda acompanham um comando', () => {
    const running = new Set([cmd(1), cmd(2)]);
    expect(commandSessionsOverLimit(TAB, [cmd(1), cmd(2), cmd(3), cmd(4)], running, 2)).toEqual([cmd(3), cmd(4)]);
    expect(commandSessionsOverLimit(TAB, [cmd(1), cmd(2), cmd(3)], new Set([cmd(1), cmd(2), cmd(3)]), 2)).toEqual([cmd(1)]);
  });

  it('só conta os terminais da própria aba', () => {
    const names = [TAB, `${TAB}_claude`, cmd(1), cmd(2), 'bento_outra_2_cd34_cmd1', `${TAB}_x_cmd9`];
    expect(commandSessionsOverLimit(TAB, names, new Set(), 1)).toEqual([cmd(1)]);
  });

  it('o padrão é 10 por aba', () => {
    const names = Array.from({ length: 13 }, (_, i) => cmd(i + 1));
    expect(commandSessionsOverLimit(TAB, names, new Set())).toEqual([cmd(1), cmd(2), cmd(3)]);
  });
});
