import { type TaskTabDto } from '@bento/core-domain';
import { describe, expect, it } from 'vitest';
import { findTabByDigitKey, renamedTitle } from './tabShortcuts';

describe('atalhos e nome das abas', () => {
  it('renomear: vazio ou igual ao atual não muda; o resto vai sem espaços nas pontas', () => {
    expect(renamedTitle('   ', 'Aba 1')).toBeNull();
    expect(renamedTitle(' Aba 1 ', 'Aba 1')).toBeNull();
    expect(renamedTitle('  Login SSO ', 'Aba 1')).toBe('Login SSO');
  });

  it('Alt+número continua achando a aba pela posição, não pelo nome', () => {
    const tabs = [{ id: 'a', title: 'Login SSO' }, { id: 'b', title: 'Aba 2' }] as unknown as TaskTabDto[];
    expect(findTabByDigitKey('2', tabs)?.id).toBe('b');
    expect(findTabByDigitKey('0', tabs)).toBeUndefined();
  });
});
